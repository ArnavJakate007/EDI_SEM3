"""Freeze the INSAT v3 split: v2's quota draw, with a stratiform day pinned to test.

`scripts/insat_category_census.py` found the 50-day archive has no day where clear or
cyclonic dominates at all, and only 3 where stratiform does -- a category-balanced
split is not achievable here. What IS achievable: of those 3 stratiform-dominant days,
none landed in v2's test split (2 train, 1 val), so test's reported numbers come from
an archive regime it never explicitly samples, only incidentally. This pins the 3
stratiform days across all three splits -- one each -- before anything is scored, so
test gets a stratiform day on purpose rather than by luck of the quota draw.

The stratiform-day assignment itself is decided by the same seeded systematic draw the
rest of this project uses (`assign_blocks`'s `_assign_quota_counts`, seed 1337), not
chosen by hand: {2026-01-11: test, 2026-03-18: val, 2024-01-23: train}. The remaining
47 days get v2's ordinary unweighted quota draw, with the per-split target counts
reduced by the one day already pinned to each.

    python scripts/freeze_insat_split_v3.py --out experiments/manifests/insat_days_v3.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import date, datetime, timezone
from pathlib import Path

from sattsr.data.splits import assign_blocks

PLAN = Path("experiments/insat_plan.json")
CENSUS = Path("experiments/insat_category_census.json")
OUT = Path("experiments/manifests/insat_days_v3.json")
FETCHED_PHASES = (1, 2, 3)
#: From the census (see scripts/insat_category_census.py): the only 3 of 50 days where
#: stratiform is the dominant category. Pinned so each split gets one on purpose.
PINNED = {
    date(2026, 1, 11): "test",
    date(2026, 3, 18): "val",
    date(2024, 1, 23): "train",
}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--out", type=Path, default=OUT,
                    help="Where to write the frozen day manifest.")
    ap.add_argument("--force", action="store_true",
                    help="Overwrite an existing manifest. Never used once anything is scored.")
    args = ap.parse_args()
    if args.out.exists() and not args.force:
        print(f"{args.out} exists and is frozen; refusing to overwrite")
        return 1

    plan_bytes = PLAN.read_bytes()
    plan = json.loads(plan_bytes)
    days = sorted(
        date.fromisoformat(d)
        for p in plan["phases"] if p["phase"] in FETCHED_PHASES
        for d in p["days"]
    )
    missing = set(PINNED) - set(days)
    if missing:
        raise SystemExit(f"pinned day(s) not in the fetched plan: {sorted(missing)}")

    assignment = assign_blocks(days, val_fraction=0.2, test_fraction=0.2, seed=1337,
                               order="quota", pinned=PINNED)
    split = {name: sorted(d.isoformat() for d, s in assignment.items() if s == name)
             for name in ("train", "val", "test")}

    manifest = {
        "created": datetime.now(timezone.utc).isoformat(),
        "rule": "v2's quota draw (val 0.2 test 0.2 seed 1337) over the same 50 days, "
                "with the 3 stratiform-dominant days (per insat_category_census.json) "
                "pinned one-per-split by the same seeded systematic draw -- frozen "
                "before any day is scored",
        "supersedes": "experiments/manifests/insat_days_v2.json",
        "plan_sha256": hashlib.sha256(plan_bytes).hexdigest(),
        "fetched_phases": list(FETCHED_PHASES),
        "pinned": {d.isoformat(): s for d, s in PINNED.items()},
        "test": split["test"],
        "val": split["val"],
        "train": split["train"],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(manifest, indent=1, sort_keys=False, default=str)
    args.out.write_text(text + "\n", encoding="utf-8", newline="\n")
    digest = hashlib.sha256(args.out.read_bytes()).hexdigest()

    print(f"{args.out}  sha256={digest[:16]}...")
    for name in ("test", "val", "train"):
        d = split[name]
        print(f"  {name:5} {len(d):2d} days  {d}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
