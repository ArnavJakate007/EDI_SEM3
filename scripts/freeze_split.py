"""Write and freeze the three-way split manifest.

Run once per split definition. The CSV it writes is the record of which observations
may be fit on, which may be selected on, and which may only ever be reported from; its
SHA-256 goes into every evaluation report so a figure can be matched to the population
it was measured on.

Freezing is a discipline, not a file permission: once this has run, the test rows must
not be used to pick a checkpoint, tune a loss weight, or choose among ablations. The
manifest exists so that a later reader can check whether they were.

    python scripts/freeze_split.py -c configs/paper_classical.yaml \
        --out experiments/manifests/final_split_v1.csv
"""

from __future__ import annotations

import argparse
import json
from datetime import timedelta
from pathlib import Path

import numpy as np

from sattsr.cli import _cached_refs
from sattsr.config import load_config
from sattsr.data.splits import (
    SPLIT_NAMES,
    assert_independent,
    split_triplets_three_way,
    write_manifest,
)
from sattsr.data.triplets import build_triplets


def _valid_fraction(tri) -> float:
    """Fraction of finite pixels in the target frame.

    Recorded per sample because a split's blocks are not interchangeable if one of
    them is half missing data: a test set of mostly-NaN scenes would read as an easy
    win on whatever metric ignores invalid pixels.
    """
    try:
        arr = np.load(tri.t1.path, mmap_mode="r")
    except Exception:
        return float("nan")
    return float(np.isfinite(np.asarray(arr)).mean())


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "-c",
        "--config",
        required=True,
        type=Path,
        help="YAML config whose split parameters define the manifest.",
    )
    ap.add_argument(
        "--out",
        required=True,
        type=Path,
        help="CSV to write; a .json sidecar beside it records the hash.",
    )
    ap.add_argument(
        "--order",
        default=None,
        choices=["stratified", "chronological"],
        help="Override the config's split order, for writing the robustness variant.",
    )
    ap.add_argument(
        "--seed",
        type=int,
        default=None,
        help="Override the config's seed. The seed sets BOTH weight init and which "
        "weeks are held out, so each seed has its own split and its own manifest.",
    )
    ap.add_argument(
        "--no-valid-fraction",
        action="store_true",
        help="Skip reading target frames; faster, leaves the column blank.",
    )
    args = ap.parse_args()

    cfg = load_config(args.config)
    order = args.order or cfg.train.split_order
    seed = args.seed if args.seed is not None else cfg.train.seed
    refs = _cached_refs(cfg)
    triplets = build_triplets(
        refs,
        step=timedelta(minutes=cfg.data.cadence_minutes),
        tolerance=timedelta(minutes=cfg.data.tolerance_minutes),
    )
    split = split_triplets_three_way(
        triplets,
        val_fraction=cfg.train.val_fraction,
        test_fraction=cfg.train.test_fraction,
        seed=seed,
        block=cfg.train.split_block,
        buffer_minutes=cfg.train.split_buffer_minutes,
        order=order,
    )
    assert_independent(split, buffer_minutes=cfg.train.split_buffer_minutes)

    meta = write_manifest(
        args.out,
        split,
        sensor=cfg.data.sensor,
        block=cfg.train.split_block,
        order=order,
        seed=seed,
        buffer_minutes=cfg.train.split_buffer_minutes,
        valid_fraction=None if args.no_valid_fraction else _valid_fraction,
    )
    meta["config"] = str(args.config)
    side = args.out.with_suffix(".json")
    side.write_text(json.dumps(meta, indent=2, sort_keys=True), encoding="utf-8")

    print(f"{args.out}  sha256={meta['sha256'][:16]}...")
    print(f"  counts  {meta['counts']}")
    for name in SPLIT_NAMES:
        blocks = meta["blocks"][name]
        print(f"  {name:6} {len(blocks):3d} blocks  {blocks[0]} .. {blocks[-1]}")
    print(f"  provenance written to {side}")


if __name__ == "__main__":
    main()
