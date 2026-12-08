"""Freeze the INSAT day-sampling plan before fetching any of it, split into phases.

Mirrors `scripts/fetch_mesoscale.py`'s discipline: every day is picked once, up front,
spread evenly across the full date range with no weather-based selection, and the
assignment does not change as later phases are fetched. Unlike the GOES mesoscale
plan, there is no existing INSAT archive to exclude weeks from -- this is the first
one -- so `taken` is simply empty.

Phased on purpose, not fetched as one block: MOSDAC's own 429 handling distinguishes
a per-minute limit (retried) from a daily limit (the script logs out and exits), which
means an unknown daily quota exists. A 50-day pull in one sitting risks hitting it
partway through with no idea how far it got. Phase 1 (5 days) proves the whole
fetch -> cache -> fine-tune -> evaluate pipeline works before any more time is spent;
phase 2 (+15, 20 total) is enough day-blocks for a first real 3-way split and a
pre-registered fine-tune; phase 3 (+30, 50 total) matches the GOES mesoscale
archive's scale.

    python scripts/plan_insat_days.py --dry-run
    python scripts/plan_insat_days.py
"""

from __future__ import annotations

import argparse
import json
from datetime import date, datetime, timezone
from pathlib import Path

from sattsr.io.mesoscale import free_weeks, iso_week, pick_days

PLAN = Path("experiments/insat_plan.json")
#: Confirmed server-side on 2026-12-01: 47,159 files / 1.06 TB available for
#: 3RIMG_L1C_ASIA_MER across exactly this range (scripts/score_tvl1_baseline.py's
#: sibling dry-run check, not this script -- see docs/tvl1-baseline-result.md context
#: in chat history). Not re-verified here; if the range turns out unavailable at the
#: fetch step, that fetch fails loudly rather than this plan silently being wrong.
DEFAULT_START = date(2024, 1, 1)
PHASE_SIZES = (5, 15, 30)       # cumulative: 5, 20, 50


def build_plan(total_days: int, start: date, end: date) -> list[str]:
    weeks = free_weeks(start, end, taken=set())
    days = pick_days(weeks, total_days, start=start, end=end)
    return [d.isoformat() for d in days]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--start", type=date.fromisoformat, default=DEFAULT_START,
                    help="Earliest eligible day, YYYY-MM-DD.")
    ap.add_argument("--end", type=date.fromisoformat, default=datetime.now(timezone.utc).date(),
                    help="Latest eligible day, YYYY-MM-DD. Defaults to today.")
    ap.add_argument("--phases", type=int, nargs="+", default=list(PHASE_SIZES),
                    help="Cumulative phase sizes, e.g. 5 15 30 means phase boundaries "
                         "at day 5, day 20, day 50.")
    ap.add_argument("--out", type=Path, default=PLAN,
                    help="Where to write the frozen plan JSON.")
    ap.add_argument("--dry-run", action="store_true",
                    help="Print the plan without writing it.")
    args = ap.parse_args()

    total = sum(args.phases)
    days = build_plan(total, args.start, args.end)
    if len(days) < total:
        print(f"only {len(days)} distinct weeks available for {total} requested days "
              f"between {args.start} and {args.end}")

    phases: list[dict] = []
    cursor = 0
    for i, size in enumerate(args.phases, 1):
        chunk = days[cursor : cursor + size]
        phases.append({"phase": i, "days": chunk,
                       "cumulative_days": cursor + len(chunk)})
        cursor += size

    plan = {
        "created": datetime.now(timezone.utc).isoformat(),
        "start": args.start.isoformat(), "end": args.end.isoformat(),
        "rule": "free_weeks/pick_days, weather-blind, evenly spread, frozen before "
                "any day beyond phase 1 is fetched",
        "total_days_planned": len(days),
        "phases": phases,
    }

    print(f"{len(days)} days planned, {len(args.phases)} phases")
    for p in phases:
        gb = len(p["days"]) * 1.04
        print(f"  phase {p['phase']}: {len(p['days'])} days (~{gb:.1f} GB), "
              f"cumulative {p['cumulative_days']} days "
              f"(~{p['cumulative_days']*1.04:.1f} GB)")
        print(f"    weeks: {sorted({iso_week(date.fromisoformat(d)) for d in p['days']})}")

    if args.dry_run:
        return 0
    if args.out.exists():
        print(f"\n{args.out} already exists; refusing to overwrite a frozen plan")
        return 1
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(plan, indent=2), encoding="utf-8", newline="\n")
    print(f"\nwritten to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
