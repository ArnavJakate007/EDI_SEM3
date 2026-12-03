"""Freeze the INSAT day-level train/val/test split, before any day is scored.

Mirrors `scripts/freeze_mesoscale_split.py`'s discipline on a simpler archive: INSAT
has no companion 10-minute archive it could leak against, so there is no cross-archive
week check to repeat here. The only rule is the one that matters -- assign whole days,
not frames, to a split, and freeze that assignment before any evaluation number exists.

Takes the phase 1 + phase 2 days from the already-frozen `experiments/insat_plan.json`
(the 20 days actually fetched and verified; phase 3's 30 days are not on disk yet and
are therefore not eligible for this split). Assignment by `quota`, val 20%, test 20%,
seed 1337 -- the same seed and method `freeze_mesoscale_split.py` uses, for the same
reason: exact fractions, each split spread evenly across the fetched range.

    python scripts/freeze_insat_split.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

from sattsr.data.splits import assign_blocks

PLAN = Path("experiments/insat_plan.json")
OUT = Path("experiments/manifests/insat_days_v1.json")
#: Only phases actually fetched + verified as of this freeze (see Phase 2 completion,
#: 2026-12-03). Phase 3 (30 more days) is not on disk and is excluded on purpose.
FETCHED_PHASES = (1, 2)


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
        d
        for p in plan["phases"] if p["phase"] in FETCHED_PHASES
        for d in p["days"]
    )

    assignment = assign_blocks(days, val_fraction=0.2, test_fraction=0.2, seed=1337,
                               order="quota")
    split = {name: sorted(d for d, s in assignment.items() if s == name)
             for name in ("train", "val", "test")}

    manifest = {
        "created": datetime.now(timezone.utc).isoformat(),
        "rule": "quota over the 20 fetched+verified days (phases 1-2), "
                "val 0.2 test 0.2 seed 1337, frozen before any day is scored",
        "plan_sha256": hashlib.sha256(plan_bytes).hexdigest(),
        "fetched_phases": list(FETCHED_PHASES),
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
