"""Freeze the three-way split manifest for the 1-minute GOES-19 arms.

A thin wrapper around freeze_split.py's logic. Run this ONCE after the
pre-registration doc is committed and BEFORE any training starts. The manifest
it writes is the record of which triplets may be used for training, validation,
and final testing. Its SHA-256 goes into every evaluation report.

    python scripts/freeze_1min_split.py

The manifest lands at experiments/manifests/split_1min_v1.csv.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pandas as pd

OUT = Path("experiments/manifests/split_1min_v1.csv")
CONFIG = Path("configs/paper_classical_1min.yaml")


def main() -> None:
    if OUT.exists():
        print(f"manifest already exists at {OUT} — delete it to re-freeze")
        sys.exit(0)

    OUT.parent.mkdir(parents=True, exist_ok=True)

    # Delegate to freeze_split.py, which calls assert_independent and write_manifest.
    # --order is omitted: the config sets split_order=quota and freeze_split.py
    # falls back to that when no CLI override is given.
    result = subprocess.run(
        [
            sys.executable,
            "scripts/freeze_split.py",
            "-c",
            str(CONFIG),
            "--out",
            str(OUT),
            "--no-valid-fraction",
        ],  # skip per-frame validity check for speed
        check=True,
    )

    # Print a week-count summary so the caller can verify bootstrap viability.
    df = pd.read_csv(OUT)
    print("\nISO-week counts per split:")
    for split_name in ("train", "val", "test"):
        sub = df[df["split"] == split_name]
        weeks = sub["iso_week"].nunique() if "iso_week" in sub.columns else "?"
        print(f"  {split_name:6}: {len(sub):5d} triplets, {weeks} ISO weeks")

    sidecar = OUT.with_suffix(".json")
    if sidecar.exists():
        meta = json.loads(sidecar.read_text())
        print(f"\nsha256={meta.get('sha256', '?')[:16]}...")
        print(f"counts: {meta.get('counts', {})}")


if __name__ == "__main__":
    main()
