"""Score the variance arms' calibration on the 10-minute test split, as pre-registered.

docs/calibration-rerun-preregistration.md. For each seed: H1's 160 test triplets, the
predicted frame and variance at each triplet's own t, sigma in kelvin, and a fixed,
data-blind subsample of every STRIDE-th pixel in each direction. Calibrated in a seed if
z-spread is in [0.90, 1.10] and calibration error is below 0.20 K; replicates if at
least 2 of 3 seeds are calibrated. Also reported without thresholds: the convective
stratum, the clean-input subset, and the frame-quality cost against A0 on identical
triplets.

Validated on planted effects in tests/test_calibration_eval.py -- including the scaling
from the model's normalised log-variance to kelvin, the step a silent error would most
likely hide in -- before it scores a real arm.

    python scripts/calibration_eval.py
"""

from __future__ import annotations

import argparse
import contextlib
import json
import sys
from pathlib import Path

import numpy as np
import torch

STRIDE = 4
Z_BAND = (0.90, 1.10)
ERROR_MAX_K = 0.20
CONVECTIVE_K = 235.0
SEEDS = (1337, 2024, 7)


def calibration(sigma: np.ndarray, error: np.ndarray) -> dict:
    from sattsr.infer.validation import calibration_error, reliability_bins, z_scores

    bins = reliability_bins(sigma, error)
    z = z_scores(error, sigma)
    return {
        "calibration_error": float(calibration_error(bins)),
        "z_spread": float(np.std(z)) if z.size else float("nan"),
        "n": int(z.size),
        "bins": bins,
    }


def calibrated(cal: dict) -> bool:
    return Z_BAND[0] <= cal["z_spread"] <= Z_BAND[1] and cal["calibration_error"] < ERROR_MAX_K


def replicates(per_seed: list[dict]) -> bool:
    return sum(calibrated(c) for c in per_seed) >= 2


def collect(model, triplets, *, device, norm, tile_size, tile_overlap):
    """Subsampled (sigma, error, truth, clean) arrays and per-triplet frame metrics."""
    from sattsr.data.index import load_cached
    from sattsr.eval.metrics import metric_suite
    from sattsr.infer.recursive import _predict

    sig, err, tru, cln, rows = [], [], [], [], []
    for tri in triplets:
        i0, gt, i2 = load_cached(tri.t0), load_cached(tri.t1), load_cached(tri.t2)
        pred, var = _predict(
            model,
            i0,
            i2,
            device=device,
            norm=norm,
            tile_size=tile_size,
            tile_overlap=tile_overlap,
            t=float(tri.t),
            want_variance=True,
        )
        if var is None:
            raise ValueError("this model has no variance head")
        s = np.sqrt(var)[::STRIDE, ::STRIDE]
        e = (pred - gt)[::STRIDE, ::STRIDE]
        g = gt[::STRIDE, ::STRIDE]
        clean = all(bool(np.isfinite(x).all()) for x in (i0, gt, i2))
        ok = np.isfinite(s) & np.isfinite(e) & (s > 0)
        sig.append(s[ok])
        err.append(e[ok])
        tru.append(g[ok])
        cln.append(np.full(int(ok.sum()), clean))
        m = metric_suite(pred, gt, data_range=norm.data_range)
        rows.append(
            {
                "timestamp": tri.t1.timestamp.isoformat(),
                "mae": m["mae"],
                "psnr": m["psnr"],
                "clean": clean,
            }
        )
    cat = lambda xs: np.concatenate(xs) if xs else np.array([])  # noqa: E731
    return cat(sig), cat(err), cat(tru), cat(cln).astype(bool), rows


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--device",
        default="cuda" if torch.cuda.is_available() else "cpu",
        help="Torch device for the model.",
    )
    ap.add_argument(
        "--limit", type=int, default=160, help="Test triplets per seed, pre-registered at H1's 160."
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    from sattsr.cli import evaluation_triplets
    from sattsr.config import load_config
    from sattsr.eval.report import _subsample
    from sattsr.models.interpolator import build_model
    from sattsr.train.checkpoint import load_checkpoint

    out_dir = Path("reports/calibration")
    out_dir.mkdir(parents=True, exist_ok=True)
    summary = {}
    for seed in SEEDS:
        cfg = load_config(f"experiments/configs/var_s{seed}.yaml")
        ckpt = Path(f"checkpoints/var_s{seed}/best.pt")
        payload = torch.load(ckpt, map_location="cpu", weights_only=False)
        a0 = torch.load(
            f"checkpoints/clean_classical_s{seed}/best.pt", map_location="cpu", weights_only=False
        )
        if payload["extra"].get("test_digest") != a0["extra"].get("test_digest"):
            print(f"seed {seed}: test split differs from A0's -- excluded")
            continue
        model = build_model(cfg.model)
        load_checkpoint(ckpt, model, strict=True)
        model.eval().to(args.device)
        triplets = _subsample(evaluation_triplets(cfg, split="test"), args.limit)
        sig, err, tru, cln, rows = collect(
            model,
            triplets,
            device=torch.device(args.device),
            norm=cfg.data.normalization,
            tile_size=cfg.train.tile_size,
            tile_overlap=cfg.train.tile_overlap,
        )

        a0_rep = json.loads(
            Path(f"reports/test_fixed/test_clean_classical_s{seed}.json").read_text(
                encoding="utf-8"
            )
        )
        a0_rows = {
            s["timestamp"]: s["metrics"] for s in a0_rep["samples"] if s["method"] == "model"
        }
        if {r["timestamp"] for r in rows} != set(a0_rows):
            print(f"seed {seed}: scored different triplets from A0 -- cost not computed")
            cost = None
        else:
            cost = {
                "mae_minus_a0": float(
                    np.mean([r["mae"] - a0_rows[r["timestamp"]]["mae"] for r in rows])
                ),
                "psnr_minus_a0": float(
                    np.mean([r["psnr"] - a0_rows[r["timestamp"]]["psnr"] for r in rows])
                ),
            }
        res = {
            "all": calibration(sig, err),
            "convective": calibration(sig[tru < CONVECTIVE_K], err[tru < CONVECTIVE_K]),
            "clean_inputs": calibration(sig[cln], err[cln]),
            "cost_vs_a0": cost,
            "n_triplets": len(rows),
        }
        res["calibrated"] = calibrated(res["all"])
        (out_dir / f"cal_s{seed}.json").write_text(
            json.dumps(res, indent=1, default=float), encoding="utf-8"
        )
        summary[seed] = res
        a = res["all"]
        print(
            f"seed {seed}: calibration error {a['calibration_error']:.3f} K, "
            f"z-spread {a['z_spread']:.3f} -> "
            f"{'CALIBRATED' if res['calibrated'] else 'not calibrated'}"
            + (
                f"; cost vs A0: MAE {cost['mae_minus_a0']:+.3f} K, "
                f"PSNR {cost['psnr_minus_a0']:+.2f} dB"
                if cost
                else ""
            ),
            flush=True,
        )
    if len(summary) == len(SEEDS):
        print(
            "\nREPLICATES"
            if replicates([summary[s]["all"] for s in SEEDS])
            else "\nDOES NOT REPLICATE"
        )
    else:
        print(f"\nunresolved: {len(summary)} of {len(SEEDS)} seeds scored")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
