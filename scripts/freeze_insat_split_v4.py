"""Freeze the INSAT v4 split: category-stratified across all four fetched phases.

Phase 4 (53 IBTrACS-sourced cyclone days) was fetched specifically because v2/v3's
weather-blind archive had zero cyclonic-dominant days (`insat_category_census.py`).
Re-running the census over the full 103-day archive confirms the fetch worked by the
project's own BT/vorticity heuristic, not just by IBTrACS wind speed:

    clear        0 day(s)
    stratiform   3 day(s)
    convective  76 day(s)
    cyclonic    24 day(s)

v3 pinned its 3 rare stratiform days one-per-split by hand because there were too few
to do anything else. With 24 cyclonic days there is enough volume to do better: run
the project's own seeded quota draw (`assign_blocks`, seed 1337, val/test 0.2 each)
*independently within each category*, then merge. Every split gets ~20% of every
category that has enough days to support it, not just convective diluted by
incidental cyclonic/stratiform days wherever the single archive-wide draw happened to
place them. v3's by-hand pinning falls out of this as the special case n=3 forces
(round(3*0.2)=1 test, 1 val, 1 train) -- same methodology, not a different one.

    python scripts/freeze_insat_split_v4.py --out experiments/manifests/insat_days_v4.json
"""

from __future__ import annotations

import argparse
import hashlib
import json
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

from sattsr.data.splits import assign_blocks

PLAN = Path("experiments/insat_plan.json")
CENSUS = Path("experiments/insat_category_census.json")
OUT = Path("experiments/manifests/insat_days_v4.json")
FETCHED_PHASES = (1, 2, 3, 4)
VAL_FRACTION = 0.2
TEST_FRACTION = 0.2
SEED = 1337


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

    census = json.loads(CENSUS.read_text(encoding="utf-8"))
    dominant_by_day = {date.fromisoformat(d): cat
                        for d, cat in census["dominant_by_day"].items()}
    missing = set(days) - set(dominant_by_day)
    if missing:
        raise SystemExit(f"day(s) in the plan have no census entry (re-run "
                          f"insat_category_census.py?): {sorted(missing)}")

    by_category: dict[str, list[date]] = defaultdict(list)
    for d in days:
        by_category[dominant_by_day[d]].append(d)

    # Independently quota-draw each category (seed 1337, same val/test fractions the
    # rest of this project uses), then merge -- so every split gets its share of every
    # category that has enough days to support one, not just whatever the single
    # archive-wide draw happened to hand it.
    assignment: dict[date, str] = {}
    category_splits: dict[str, dict[str, list[str]]] = {}
    for category in sorted(by_category):
        cat_days = sorted(by_category[category])
        cat_assignment = assign_blocks(cat_days, val_fraction=VAL_FRACTION,
                                        test_fraction=TEST_FRACTION, seed=SEED,
                                        order="quota")
        assignment.update(cat_assignment)
        category_splits[category] = {
            name: sorted(d.isoformat() for d, s in cat_assignment.items() if s == name)
            for name in ("train", "val", "test")
        }

    # Sanity check: merging independent per-category assignments is a partition of
    # `days` by construction (each day belongs to exactly one category), but confirm
    # it rather than assume it.
    assert set(assignment) == set(days), "category merge did not cover every day"

    split = {name: sorted(d.isoformat() for d, s in assignment.items() if s == name)
             for name in ("train", "val", "test")}

    manifest = {
        "created": datetime.now(timezone.utc).isoformat(),
        "rule": "category-stratified quota draw: each dominant category "
                "(per insat_category_census.json) is quota-split independently "
                f"(val {VAL_FRACTION} test {TEST_FRACTION} seed {SEED}), then merged -- "
                "every split gets its share of every category with enough days to "
                "support one, rather than one archive-wide draw diluting rare "
                "categories wherever they happen to land",
        "supersedes": "experiments/manifests/insat_days_v3.json",
        "plan_sha256": hashlib.sha256(plan_bytes).hexdigest(),
        "fetched_phases": list(FETCHED_PHASES),
        "category_counts": {cat: len(d) for cat, d in sorted(by_category.items())},
        "category_splits": category_splits,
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
        print(f"  {name:5} {len(d):3d} days")
    print("\nper-category split (train/val/test):")
    for cat, s in sorted(category_splits.items()):
        print(f"  {cat:11} {len(s['train']):3d}/{len(s['val']):3d}/{len(s['test']):3d}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
