"""Census how INSAT's event categories (clear/stratiform/convective/cyclonic) are
distributed across days, before attempting a category-stratified split.

The v2 test split (`insat_days_v2.json`) scored 373/378 convective, 5 stratiform, 0
clear, 0 cyclonic -- but that may just reflect which 10 days the day-quota split
happened to pick, not the archive's actual composition. This reads every cached frame
in the full 50-day archive, classifies every triplet with the same heuristic
`sattsr.eval.events.classify_event` uses at evaluation time, and reports the dominant
category per day. That tells us whether a category-balanced split is even possible
before doing the work of building one.

    python scripts/insat_category_census.py
"""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path

import numpy as np

from sattsr.cli import _cached_refs
from sattsr.config import load_config
from sattsr.data.index import load_cached
from sattsr.data.triplets import build_triplets
from sattsr.eval.events import classify_event

CONFIG = Path("configs/insat.yaml")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--config",
        default=str(CONFIG),
        type=Path,
        help="YAML config (default: configs/insat.yaml)",
    )
    args = ap.parse_args()
    cfg = load_config(args.config)
    refs = _cached_refs(cfg)
    triplets = build_triplets(
        refs,
        step=timedelta(minutes=cfg.data.cadence_minutes),
        tolerance=timedelta(minutes=cfg.data.tolerance_minutes),
    )
    print(f"{len(refs)} cached frames, {len(triplets)} triplets total")

    by_day: dict[str, Counter] = defaultdict(Counter)
    overall = Counter()
    for tri in triplets:
        i0 = load_cached(tri.t0)
        truth = load_cached(tri.t1)
        i2 = load_cached(tri.t2)
        category = classify_event(
            np.stack([i0, truth, i2]), data_range=cfg.data.normalization.data_range
        )
        day = tri.t1.timestamp.date().isoformat()
        by_day[day][category.value] += 1
        overall[category.value] += 1

    print("\noverall triplet counts by category:")
    for cat in ("clear", "stratiform", "convective", "cyclonic"):
        print(f"  {cat:11} {overall.get(cat, 0)}")

    dominant_by_day = {day: counts.most_common(1)[0][0] for day, counts in by_day.items()}
    days_by_dominant = Counter(dominant_by_day.values())
    print(f"\n{len(by_day)} days with cached data; dominant category per day:")
    for cat in ("clear", "stratiform", "convective", "cyclonic"):
        print(f"  {cat:11} {days_by_dominant.get(cat, 0)} day(s)")

    out = Path("experiments/insat_category_census.json")
    out.write_text(
        json.dumps(
            {
                "n_frames": len(refs),
                "n_triplets": len(triplets),
                "overall": dict(overall),
                "by_day": {day: dict(counts) for day, counts in sorted(by_day.items())},
                "dominant_by_day": dominant_by_day,
                "days_by_dominant_category": dict(days_by_dominant),
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    print(f"\nwritten to {out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
