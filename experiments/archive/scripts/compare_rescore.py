"""The falsifiable integrity check on the protocol-corrected re-score.

Written before the re-score finished, as the pre-registration addendum requires. The
fix changes how missing pixels reach the model and nothing else, so it makes a sharp
prediction:

  * on a triplet whose three frames are 100% finite, `fill_missing` returns its input
    unchanged, so the model's per-sample metrics must reproduce the original run to
    within GPU floating-point noise -- |delta MAE| below TOLERANCE_K;
  * baseline code did not change, so baseline metrics must reproduce exactly.

If either fails, something other than the fill changed between the two runs, and the
re-score is void however its verdict reads. Only when both hold is the change on the
degraded triplets attributable to the fill.

    python scripts/compare_rescore.py
"""

from __future__ import annotations

import argparse
import contextlib
import csv
import json
import sys
from datetime import datetime
from pathlib import Path

import numpy as np

#: GPU convolutions are not bit-reproducible run to run; a real behavioural change on
#: a clean frame would be orders of magnitude larger than this.
TOLERANCE_K = 1e-3


def frame_finite(stamp: datetime, cache: Path) -> float:
    path = cache / stamp.strftime("%Y%m%d") / f"{stamp.strftime('%H%M%S')}.npy"
    return float(np.isfinite(np.load(path, mmap_mode="r")).mean())


def per_sample(report: dict) -> dict[tuple[str, str], float]:
    return {(s["timestamp"], s["method"]): s["metrics"].get("mae") for s in report["samples"]}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--original",
        type=Path,
        default=Path("reports"),
        help="Directory with the first run's test_clean_*.json.",
    )
    ap.add_argument(
        "--fixed",
        type=Path,
        default=Path("reports/test_fixed"),
        help="Directory with the protocol-corrected re-score.",
    )
    ap.add_argument(
        "--cache",
        type=Path,
        default=Path("cache/goes19"),
        help="Frame cache, to measure each frame's finite fraction.",
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    void = incomplete = False
    for seed in (1337, 2024, 7):
        with open(f"experiments/manifests/final_split_v1_s{seed}.csv", encoding="utf-8") as fh:
            stamps = {
                datetime.fromisoformat(r["t1"]): (
                    datetime.fromisoformat(r["t0"]),
                    datetime.fromisoformat(r["t2"]),
                )
                for r in csv.DictReader(fh)
                if r["split"] == "test"
            }
        for arm in ("classical", "raft"):
            name = f"test_clean_{arm}_s{seed}.json"
            orig_p, fix_p = args.original / name, args.fixed / name
            if not fix_p.exists():
                print(f"{name}: no re-score yet")
                incomplete = True
                continue
            orig = per_sample(json.loads(orig_p.read_text(encoding="utf-8")))
            fix = per_sample(json.loads(fix_p.read_text(encoding="utf-8")))
            if orig.keys() != fix.keys():
                print(f"{name}: VOID -- the two runs scored different samples")
                void = True
                continue

            clean_dev, base_dev, degraded = 0.0, 0.0, []
            n_clean = 0
            for (ts, method), mae_o in orig.items():
                t1 = datetime.fromisoformat(ts)
                t0, t2 = stamps[t1]
                finite = min(frame_finite(t, args.cache) for t in (t0, t1, t2))
                mae_f = fix[(ts, method)]
                if method == "model":
                    if finite == 1.0:
                        n_clean += 1
                        clean_dev = max(clean_dev, abs(mae_f - mae_o))
                    else:
                        degraded.append((ts[:16], finite, mae_o, mae_f))
                else:
                    base_dev = max(base_dev, abs(mae_f - mae_o))

            ok = clean_dev < TOLERANCE_K and base_dev == 0.0
            void |= not ok
            print(
                f"{name}: {n_clean} clean triplets, max |dMAE| {clean_dev:.2e} K; "
                f"baselines max |dMAE| {base_dev:.2e} K -> {'ok' if ok else 'VOID'}"
            )
            for ts, finite, mae_o, mae_f in degraded:
                print(
                    f"    degraded {ts}  min finite {finite:.2f}  "
                    f"model MAE {mae_o:.3f} -> {mae_f:.3f} K"
                )

    # Three outcomes, never two: a run with nothing to compare must not read as VALID.
    if void:
        print("\nre-score VOID: something other than the fill changed")
    elif incomplete:
        print("\nre-score INCOMPLETE: not every arm has been re-scored; no verdict")
    else:
        print("\nre-score VALID: clean triplets reproduce, baselines identical")
    return 0 if not (void or incomplete) else 1


if __name__ == "__main__":
    raise SystemExit(main())
