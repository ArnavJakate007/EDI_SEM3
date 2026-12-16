"""Grow the one-minute mesoscale archive, by a plan frozen before the first download.

The 10-minute archive cannot teach the interpolator's time input (two distinct values
of t across 2,287 triplets), and 46 days of it leave seed spread larger than the effect
being measured. One-minute mesoscale fixes the first and is cheap enough to fix the
second: 365 KB per granule, ~175 MB per eight-hour day.

**The plan is frozen.** Days are chosen once, written to `--plan`, and every later run
reads that file. Recomputing from the cache's current contents would exclude each newly
fetched day's week from the next computation, shift the spacing, and pick different
days -- an archive whose membership depended on how many times the script had run.

**Leakage rule.** A planned day never falls in an ISO week that the 10-minute archive
touches under any seed's split, nor in a week of the nine legacy G4 days. So a model
trained on this archive can still be scored on any 10-minute test split without having
seen that week's weather.

**Selection is weather-blind.** Days are spread evenly over the calendar, the UTC window
rotates through 00-08, 08-16 and 16-24 so the diurnal cycle is covered, and the sector
tried first alternates. Nothing about a day's weather enters the choice -- unlike the
G4 fetch, which kept the coldest days because it was studying convection.

    python scripts/fetch_mesoscale.py --dry-run
    python scripts/fetch_mesoscale.py --limit 3          # pilot: first three planned days
    python scripts/fetch_mesoscale.py                    # everything not yet fetched
"""

from __future__ import annotations

import argparse
import contextlib
import csv
import json
import sys
import time
from datetime import UTC, date, datetime
from pathlib import Path

from sattsr.io import mesoscale as ms

DEFAULT_MANIFESTS = [
    Path(f"experiments/manifests/final_split_v1_s{seed}.csv") for seed in (1337, 2024, 7)
]
#: GOES-19 became GOES-East on 2025-04-07. Earlier data comes from the post-launch
#: checkout position and is excluded rather than mixed in.
OPERATIONAL_FROM = date(2025, 4, 7)


def taken_weeks(manifests: list[Path], cache_root: Path) -> set[tuple[int, int]]:
    """Weeks no new day may use: every 10-minute week, plus the legacy G4 days' weeks.

    Legacy days are recognised by having no `segment.json` -- every day this script
    writes has one -- so the set does not grow as the plan is executed.
    """
    weeks: set[tuple[int, int]] = set()
    for path in manifests:
        if not path.exists():
            raise FileNotFoundError(f"{path}: the leakage rule needs every split manifest")
        with path.open(encoding="utf-8") as fh:
            for row in csv.DictReader(fh):
                # All three stamps: a triplet starting 23:50 on a Sunday ends in the
                # next ISO week, and that week is as touched as the first.
                for col in ("t0", "t1", "t2"):
                    weeks.add(ms.iso_week(date.fromisoformat(row[col][:10])))
    if cache_root.exists():
        for day_dir in cache_root.iterdir():
            if (
                day_dir.is_dir()
                and len(day_dir.name) == 8
                and day_dir.name.isdigit()
                and not (day_dir / "segment.json").exists()
            ):
                d = datetime.strptime(day_dir.name, "%Y%m%d").date()
                weeks.add(ms.iso_week(d))
    return weeks


def build_plan(n: int, start: date, end: date, taken: set[tuple[int, int]]) -> list[dict]:
    weeks = ms.free_weeks(start, end, taken)
    days = ms.pick_days(weeks, n, start=start, end=end)
    plan = []
    for i, d in enumerate(days):
        h0, h1 = ms.hour_window(i)
        plan.append(
            {
                "index": i,
                "day": d.isoformat(),
                "iso_week": list(ms.iso_week(d)),
                "hours": [h0, h1],
                "sectors": [1, 2] if i % 2 == 0 else [2, 1],
            }
        )
    return plan


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--cache",
        type=Path,
        default=Path("cache/goes19_1min"),
        help="Cache root; frames land in <cache>/<YYYYMMDD>/<HHMMSS>.npy.",
    )
    ap.add_argument(
        "--raw",
        type=Path,
        default=Path("data/raw/goes19_mesoscale"),
        help="Scratch for downloaded granules, deleted after each day.",
    )
    ap.add_argument(
        "--plan",
        type=Path,
        default=Path("experiments/mesoscale_plan.json"),
        help="Frozen day plan. Written on first run, read on every later one.",
    )
    ap.add_argument(
        "--log",
        type=Path,
        default=Path("experiments/mesoscale_fetch.jsonl"),
        help="One JSON line per attempted day, appended.",
    )
    ap.add_argument(
        "--days",
        type=int,
        default=51,
        help="New days to plan. Used only when the plan does not exist yet.",
    )
    ap.add_argument(
        "--start",
        type=date.fromisoformat,
        default=OPERATIONAL_FROM,
        help="First eligible day (GOES-19 operational as GOES-East).",
    )
    ap.add_argument(
        "--end", type=date.fromisoformat, default=date(2026, 10, 21), help="Last eligible day."
    )
    ap.add_argument(
        "--min-frames",
        type=int,
        default=120,
        help="Shortest stable run worth keeping, in one-minute frames.",
    )
    ap.add_argument(
        "--limit",
        type=int,
        default=None,
        help="Fetch at most this many planned days that are not done yet.",
    )
    ap.add_argument(
        "--dry-run", action="store_true", help="Print the plan and what is already done, then stop."
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    if args.plan.exists():
        plan = json.loads(args.plan.read_text(encoding="utf-8"))["days"]
        print(f"plan: {len(plan)} days from {args.plan} (frozen)")
    else:
        taken = taken_weeks(DEFAULT_MANIFESTS, args.cache)
        plan = build_plan(args.days, args.start, args.end, taken)
        if len(plan) < args.days:
            print(f"only {len(plan)} eligible weeks for {args.days} requested days")
        args.plan.parent.mkdir(parents=True, exist_ok=True)
        args.plan.write_text(
            json.dumps(
                {
                    "created": datetime.now(UTC).isoformat(),
                    "start": args.start.isoformat(),
                    "end": args.end.isoformat(),
                    "excluded_weeks": sorted(list(w) for w in taken),
                    "rule": "no ISO week touched by any 10-minute split manifest or legacy G4 day",
                    "days": plan,
                },
                indent=1,
            ),
            encoding="utf-8",
            newline="\n",
        )
        print(
            f"plan: {len(plan)} days written to {args.plan} "
            f"({len(taken)} weeks excluded by the leakage rule)"
        )

    pending = [p for p in plan if not (args.cache / p["day"].replace("-", "")).exists()]
    print(f"done: {len(plan) - len(pending)}   pending: {len(pending)}")
    if args.dry_run:
        for p in plan:
            state = "pending" if p in pending else "present"
            print(
                f"  {p['day']}  wk {p['iso_week'][0]}-{p['iso_week'][1]:02d}  "
                f"{p['hours'][0]:02d}-{p['hours'][1]:02d}Z  M{p['sectors'][0]} first  {state}"
            )
        return 0

    import s3fs

    from sattsr.io.goes import Goes19Reader

    fs = s3fs.S3FileSystem(anon=True)
    reader = Goes19Reader()
    todo = pending[: args.limit] if args.limit else pending
    args.log.parent.mkdir(parents=True, exist_ok=True)
    ok = frames = 0
    for k, p in enumerate(todo, 1):
        started = time.time()
        try:
            rec = ms.fetch_day(
                fs,
                date.fromisoformat(p["day"]),
                hours=range(*p["hours"]),
                sectors=p["sectors"],
                cache_root=args.cache,
                raw_root=args.raw,
                reader=reader,
                min_frames=args.min_frames,
            )
        except Exception as exc:  # record, never abort the run
            rec = {"day": p["day"], "status": f"FAILED {type(exc).__name__}: {exc}"}
        rec["seconds"] = round(time.time() - started, 1)
        with args.log.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(rec) + "\n")
        if rec.get("status") == "ok":
            ok += 1
            frames += rec["frames"]
            print(
                f"[{k}/{len(todo)}] {p['day']} M{rec['sector']} {rec['frames']} frames "
                f"{rec['first'][11:16]}-{rec['last'][11:16]}Z "
                f"finite {rec['finite_mean']:.3f} runs {rec['attempts'][-1]['runs'][:4]} "
                f"({rec['seconds']:.0f}s)",
                flush=True,
            )
        else:
            print(
                f"[{k}/{len(todo)}] {p['day']} {rec['status']} ({rec['seconds']:.0f}s)", flush=True
            )

    print(f"\n{ok}/{len(todo)} days ok, {frames} frames written")
    return 0 if ok == len(todo) else 1


if __name__ == "__main__":
    raise SystemExit(main())
