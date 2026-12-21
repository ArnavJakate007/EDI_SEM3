"""The pre-registered analysis of the INSAT multi-seed replication: H1-INSAT, H2-INSAT.

Reads the per-seed reports written by `scripts/insat_multiseed.py` and evaluates the
two hypotheses fixed in `docs/insat-multiseed-preregistration.md`, with the acceptance
rules as written there. Nothing here chooses a seed, a metric or a threshold.

Unlike the GOES replication (`scripts/paired_seeds.py`), each INSAT seed holds its own
day-quota split -- the seed sets both weight init and which days are held out, per
this project's `scripts/sweep_flow_source.py` convention -- so per-seed numbers are not
directly comparable to each other; only the sign and the cross-seed aggregate are.

    python scripts/insat_multiseed_analysis.py
    python scripts/insat_multiseed_analysis.py --out docs/insat-multiseed-result.md
"""

from __future__ import annotations

import argparse
import contextlib
import json
import sys
from pathlib import Path

import numpy as np

from sattsr.eval.benchmark import block_bootstrap, pair_samples

REPORTS = Path("reports/insat_multiseed")
METRICS = ("mae", "rmse", "psnr", "ssim")
PRIMARY = ("mae", "rmse")
SEEDS = (1337, 2024, 7)


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def relabel(samples, method: str, as_name: str) -> list[dict]:
    return [dict(row, method=as_name) for row in samples if row["method"] == method]


def interval_row(samples, *, a: str, b: str, seed: int) -> dict:
    out: dict[str, object] = {"seed": seed}
    for metric in METRICS:
        try:
            iv = block_bootstrap(pair_samples(samples, metric=metric, a=a, b=b, block="day"))
        except ValueError:
            out[metric] = None
            continue
        out[metric] = iv
    return out


def fmt(iv, digits=3) -> str:
    if iv is None:
        return "unavailable"
    return f"{iv.estimate:+.{digits}f} [{iv.lo:+.{digits}f}, {iv.hi:+.{digits}f}]"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--reports",
        type=Path,
        default=REPORTS,
        help="Directory holding scripts/insat_multiseed.py's per-seed reports.",
    )
    ap.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Where to write the result doc; printed only if omitted.",
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    found = {
        seed: (args.reports / f"finetuned_s{seed}.json", args.reports / f"zeroshot_s{seed}.json")
        for seed in SEEDS
    }
    complete = {s: p for s, p in found.items() if all(f.exists() for f in p)}
    if not complete:
        print(f"no complete seed reports in {args.reports}")
        return 1

    lines: list[str] = [
        "# INSAT multi-seed replication result",
        "",
        f"Seeds fully scored: {sorted(complete)}. "
        f"Missing: {sorted(set(found) - set(complete)) or 'none'}.",
        "",
    ]

    # --- H1-INSAT: fine-tuned model vs Farneback, per seed -------------------------
    lines += [
        "## H1-INSAT — fine-tuned model vs Farneback, per seed",
        "",
        "| seed | triplets | days | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |",
        "|---|---|---|---|---|---|---|",
    ]
    h1: dict[int, dict] = {}
    for seed in sorted(complete):
        ft_path, _ = complete[seed]
        samples = load(ft_path).get("samples") or []
        row = interval_row(samples, a="model", b="farneback", seed=seed)
        h1[seed] = row
        any_iv = next((v for k, v in row.items() if k != "seed" and v is not None), None)
        lines.append(
            f"| {seed} | {any_iv.n_samples if any_iv else '?'} | "
            f"{any_iv.n_blocks if any_iv else '?'} | "
            + " | ".join(fmt(row[m], 4 if m == "ssim" else 3) for m in METRICS)
            + " |"
        )
    lines.append("")

    # --- H2-INSAT: fine-tuned vs zero-shot, paired within each seed ----------------
    lines += [
        "## H2-INSAT — fine-tuning vs zero-shot, paired within each seed",
        "",
        "| seed | n | days | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |",
        "|---|---|---|---|---|---|---|",
    ]
    h2: dict[int, dict] = {}
    for seed in sorted(complete):
        ft_path, zs_path = complete[seed]
        merged = relabel(load(ft_path)["samples"], "model", "finetuned") + relabel(
            load(zs_path)["samples"], "model", "zeroshot"
        )
        row = interval_row(merged, a="finetuned", b="zeroshot", seed=seed)
        h2[seed] = row
        any_iv = next((v for k, v in row.items() if k != "seed" and v is not None), None)
        lines.append(
            f"| {seed} | {any_iv.n_samples if any_iv else '?'} | "
            f"{any_iv.n_blocks if any_iv else '?'} | "
            + " | ".join(fmt(row[m], 4 if m == "ssim" else 3) for m in METRICS)
            + " |"
        )
    lines.append("")

    # --- Cross-seed aggregation (H2) -----------------------------------------------
    if len(h2) >= 2:
        lines += [
            "### Across seeds (H2-INSAT)",
            "",
            "| metric | per-seed deltas | mean | sd | sign test |",
            "|---|---|---|---|---|",
        ]
        for metric in METRICS:
            deltas = [h2[s][metric].estimate for s in sorted(h2) if h2[s][metric] is not None]
            if len(deltas) < 2:
                lines.append(f"| {metric} | unavailable | — | — | — |")
                continue
            arr = np.array(deltas)
            positive = int((arr > 0).sum())
            sign_p = (2.0 * 0.5 ** len(arr)) if positive in (0, len(arr)) else None
            lines.append(
                f"| {metric} | "
                + ", ".join(f"{d:+.3f}" for d in deltas)
                + f" | {arr.mean():+.3f} | {arr.std(ddof=1):.3f} | "
                + (
                    f"{positive}/{len(arr)} positive, p = {sign_p:.3f}"
                    if sign_p is not None
                    else f"{positive}/{len(arr)} positive"
                )
                + " |"
            )
        lines.append("")

    # --- Verdict against the pre-registered rules ----------------------------------
    lines += ["## Verdict against the pre-registered acceptance rules", ""]
    h1_pass = sum(
        1
        for seed in sorted(complete)
        if all(
            h1[seed].get(m) is not None and h1[seed][m].excludes_zero and h1[seed][m].estimate > 0
            for m in PRIMARY
        )
    )
    lines.append(
        f"**H1-INSAT** (fine-tuned model beats Farneback on MAE *and* RMSE, interval "
        f"excluding zero, in at least 2 of 3 seeds): **{h1_pass} of {len(complete)} "
        f"seeds pass** -- "
        + (
            "ACCEPTED"
            if h1_pass >= 2
            else "REJECTED"
            if len(complete) >= 3
            else "UNRESOLVED, fewer than 3 seeds scored"
        )
    )
    if h2:
        psnr_deltas = [h2[s]["psnr"].estimate for s in sorted(h2) if h2[s]["psnr"] is not None]
        all_pos = bool(psnr_deltas) and all(d > 0 for d in psnr_deltas)
        mean_ok = bool(psnr_deltas) and float(np.mean(psnr_deltas)) > 0.2
        lines.append("")
        lines.append(
            f"**H2-INSAT** (all three per-seed PSNR deltas positive, mean > +0.2 dB): "
            f"all positive = {all_pos}, mean = "
            f"{(np.mean(psnr_deltas) if psnr_deltas else float('nan')):+.3f} dB -- "
            + (
                "ACCEPTED"
                if (all_pos and mean_ok and len(psnr_deltas) >= 3)
                else "REJECTED"
                if len(psnr_deltas) >= 3
                else "UNRESOLVED"
            )
        )
    lines += [
        "",
        "Intervals are percentile block bootstrap over whole test days (10 "
        "days per seed). At this block count these are indicative spreads, not "
        "calibrated 95% intervals, and 'excludes zero' is not a p-value. Each "
        "seed holds its own day-quota split, so per-seed numbers are not "
        "comparable to each other -- only the sign and the cross-seed "
        "aggregate are meaningful.",
        "",
    ]

    text = "\n".join(lines)
    print(text)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", encoding="utf-8", newline="\n")
        print(f"\nwritten to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
