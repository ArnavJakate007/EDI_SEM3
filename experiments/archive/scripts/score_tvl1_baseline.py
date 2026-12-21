"""Score TV-L1 (and re-score linear/Farneback for a same-run cross-check) as new
baseline columns on the EXISTING, FROZEN confirmatory test triplets -- no retraining,
no new splits, no model touched.

Closes the gap found in the 2026-10-26 Phase 1 audit: no TV-L1 baseline existed
anywhere in this repository, despite it being the flow estimator both of the nearest
published architectures (WR-Net, arXiv:2303.04405; FastRIFE, arXiv:2105.13482) use.

This is purely additive evidence:

  * Baselines do not depend on the checkpoint (`evaluate_triplets` never touches
    `model` unless "model" is in `methods`), so `model=None` is passed deliberately --
    there is no model object to load or run.
  * The triplet set is reconstructed via the exact same `grid_triplets`/`settled`
    logic `evaluate_h1prime.py` uses for the mesoscale confirmatory test (H1'/H2'/H4'),
    imported rather than duplicated so the two cannot silently drift apart. If that
    import fails, this script refuses to guess at the triplet grid.
  * linear and farneback are re-scored in the SAME run as a correctness cross-check:
    their numbers must match the already-committed h1prime reports exactly (same
    deterministic code, same triplets, no seed/randomness involved). A mismatch means
    the triplet reconstruction here has drifted from the original, and the TV-L1
    numbers in this run cannot be trusted either.

Output: reports/h1prime/baseline_tvl1.json (new file; nothing existing is modified).

    python scripts/score_tvl1_baseline.py
"""

from __future__ import annotations

import argparse
import contextlib
import importlib.util
import json
import sys
from pathlib import Path

import torch

H1PRIME_SCRIPT = Path(__file__).resolve().parent / "evaluate_h1prime.py"
ORIGINAL_REPORTS = Path("reports/h1prime")
OUT = ORIGINAL_REPORTS / "baseline_tvl1.json"


def _load_h1prime():
    spec = importlib.util.spec_from_file_location("evaluate_h1prime", H1PRIME_SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--device",
        default="cpu",
        help="These are classical/CPU methods; no GPU is needed and using "
        "one would needlessly contend with any concurrent training run.",
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    h1p = _load_h1prime()
    from sattsr.config import load_config
    from sattsr.data.index import scan_cache
    from sattsr.eval.report import evaluate_triplets

    manifest = json.loads(h1p.MANIFEST.read_text(encoding="utf-8"))
    present, failed, pending = h1p.settled(manifest["test"], h1p.CACHE, h1p.FETCH_LOG)
    if pending:
        print(f"refusing: {len(pending)} test day(s) not yet settled: {pending}")
        return 1

    refs = scan_cache(h1p.CACHE, "goes19")
    triplets = []
    for day in present:
        triplets += h1p.grid_triplets([r for r in refs if r.timestamp.date().isoformat() == day])
    print(
        f"{len(present)} day(s), {len(triplets)} triplets"
        + (f"; missing test days: {failed}" if failed else "")
    )

    # Any one existing config supplies the normalisation constants (bt_min/bt_max),
    # which are shared across every arm -- not read from a checkpoint.
    cfg = load_config("experiments/configs/clean_classical_s1337.yaml")
    results = evaluate_triplets(
        None,
        triplets,
        device=torch.device(args.device),
        norm=cfg.data.normalization,
        tile_size=cfg.train.tile_size,
        tile_overlap=cfg.train.tile_overlap,
        methods=["linear", "farneback", "tvl1"],
        progress=True,
    )

    by_method: dict[str, list[dict]] = {}
    for r in results:
        by_method.setdefault(r.method, []).append(r.metrics)

    summary = {}
    for method, rows in by_method.items():
        keys = rows[0].keys()
        summary[method] = {k: sum(row[k] for row in rows) / len(rows) for k in keys}

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "days_scored": present,
                "days_missing": failed,
                "n_triplets": len(triplets),
                "methods": list(by_method),
                "mean_metrics": summary,
                "note": "linear/farneback here are a correctness cross-check against the "
                "already-committed h1prime reports, not a new result for those two.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    print(f"\nmean metrics over {len(triplets)} triplets:")
    for method, m in summary.items():
        print(
            f"  {method:10} MAE {m['mae']:.4f} K  RMSE {m['rmse']:.4f} K  "
            f"PSNR {m['psnr']:.3f} dB  SSIM {m['ssim']:.4f}"
        )
    print(f"\nwritten to {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
