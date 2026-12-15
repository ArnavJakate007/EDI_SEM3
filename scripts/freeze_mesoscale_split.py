"""Freeze the mesoscale archive's day-level split from the plan, before its data exists.

The plan (`experiments/mesoscale_plan.json`) fixed which 48 days would be fetched before
the first download. This assigns them to train / val / test now, while most have not
arrived -- the strongest guard available against a test set shaped by its contents.
Days already fetched when this runs had only been QC-checked (frame counts, finite
fraction, BT range), never scored, and the manifest records which they were.

Rules, fixed here:

  * **Test and val come from the 48 planned days only.** By the plan's leakage rule none
    of them sits in an ISO week the 10-minute archive touches under any seed, so every
    test day is unseen -- in every role -- by every 10-minute model. That is what lets
    those frozen models be scored here as a true replication of H1 and H2.
  * **The nine legacy G4 days go to train only.** Two of them sit in 10-minute TEST weeks
    (2025-09-11, 2025-12-18); in train they can never contaminate a mesoscale test, and
    their 10-minute roles are recorded so a cross-archive comparison can exclude them.
  * **Assignment by `quota`**, val 20%, test 20%, seed 1337: exact fractions, each split
    spread evenly across the 18 months. A planned day that later fails to fetch is
    reported missing, never replaced -- replacement would be a choice made after seeing
    which days arrived.

    python scripts/freeze_mesoscale_split.py
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
from datetime import date, datetime, timezone
from pathlib import Path

from sattsr.data.splits import assign_blocks

PLAN = Path("experiments/mesoscale_plan.json")
CACHE = Path("cache/goes19_1min")
OUT = Path("experiments/manifests/mesoscale_days_v1.json")
MANIFESTS = [Path(f"experiments/manifests/final_split_v1_s{s}.csv") for s in (1337, 2024, 7)]


def ten_minute_roles() -> dict[tuple[int, int], dict[int, str]]:
    """ISO week -> {seed: split} for every week the 10-minute archive touches."""
    roles: dict[tuple[int, int], dict[int, str]] = {}
    for path, seed in zip(MANIFESTS, (1337, 2024, 7), strict=True):
        with path.open(encoding="utf-8") as fh:
            for row in csv.DictReader(fh):
                for col in ("t0", "t1", "t2"):
                    wk = date.fromisoformat(row[col][:10]).isocalendar()[:2]
                    roles.setdefault(wk, {})[seed] = row["split"]
    return roles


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
    planned = sorted(d["day"] for d in json.loads(plan_bytes)["days"])
    assignment = assign_blocks(planned, val_fraction=0.2, test_fraction=0.2, seed=1337,
                               order="quota")

    legacy = sorted(
        p.name for p in CACHE.iterdir()
        if p.is_dir() and len(p.name) == 8 and p.name.isdigit()
        and not (p / "segment.json").exists()
    )
    roles = ten_minute_roles()
    for day in planned:                      # the plan's own rule, re-checked here
        wk = date.fromisoformat(day).isocalendar()[:2]
        if wk in roles:
            raise AssertionError(f"planned day {day} sits in a 10-minute week {wk}")

    fetched = sorted(
        p.name for p in CACHE.iterdir() if p.is_dir() and (p / "segment.json").exists()
    )
    split = {name: sorted(d for d, s in assignment.items() if s == name)
             for name in ("train", "val", "test")}
    manifest = {
        "created": datetime.now(timezone.utc).isoformat(),
        "rule": "quota over the 48 planned days, val 0.2 test 0.2 seed 1337; "
                "legacy G4 days train-only; missing planned days reported, not replaced",
        "plan_sha256": hashlib.sha256(plan_bytes).hexdigest(),
        "test": split["test"],
        "val": split["val"],
        "train": split["train"],
        "legacy_train": [f"{d[:4]}-{d[4:6]}-{d[6:]}" for d in legacy],
        "legacy_ten_minute_roles": {
            f"{d[:4]}-{d[4:6]}-{d[6:]}": roles.get(
                datetime.strptime(d, "%Y%m%d").date().isocalendar()[:2])
            for d in legacy
        },
        "fetched_at_freeze_qc_only": [f"{d[:4]}-{d[4:6]}-{d[6:]}" for d in fetched],
    }
    args.out.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(manifest, indent=1, sort_keys=False, default=str)
    args.out.write_text(text + "\n", encoding="utf-8", newline="\n")
    digest = hashlib.sha256(args.out.read_bytes()).hexdigest()

    print(f"{args.out}  sha256={digest[:16]}...")
    for name in ("test", "val", "train"):
        days = split[name]
        print(f"  {name:5} {len(days):2d} days  {days[0]} .. {days[-1]}")
    print(f"  legacy train: {len(legacy)} days")
    already = set(manifest["fetched_at_freeze_qc_only"])
    print(f"  test days already on disk at freeze (QC-checked only): "
          f"{sorted(already & set(split['test']))}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
