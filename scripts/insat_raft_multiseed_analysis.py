"""The pre-registered analysis of the INSAT RAFT multi-seed replication: H2-INSAT-RAFT.

Reads the frozen classical-arm reports from `scripts/insat_multiseed.py`
(`reports/insat_multiseed/finetuned_s{seed}.json`, both its `model` and `farneback`
samples) and the fresh RAFT-arm reports from `scripts/insat_raft_multiseed.py`
(`reports/insat_raft_multiseed/raft_s{seed}.json`, `model` samples only), and evaluates
H2-INSAT-RAFT exactly as fixed in `docs/insat-raft-multiseed-preregistration.md`.
Nothing here chooses a seed, a metric or a threshold.

Like the INSAT multi-seed replication, each seed holds its own day-quota split, so
per-seed numbers are not directly comparable to each other; only the sign and the
cross-seed aggregate are.

    python scripts/insat_raft_multiseed_analysis.py
    python scripts/insat_raft_multiseed_analysis.py --out docs/insat-raft-multiseed-result.md
"""

from __future__ import annotations

import argparse
import contextlib
import json
import sys
from pathlib import Path

import numpy as np

from sattsr.eval.benchmark import block_bootstrap, pair_samples

CLASSICAL_DIR = Path("reports/insat_multiseed")
RAFT_DIR = Path("reports/insat_raft_multiseed")
METRICS = ("mae", "rmse", "psnr", "ssim")
PRIMARY = ("psnr",)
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
        "--classical-dir",
        type=Path,
        default=CLASSICAL_DIR,
        help="Directory holding the frozen classical-arm reports.",
    )
    ap.add_argument(
        "--raft-dir",
        type=Path,
        default=RAFT_DIR,
        help="Directory holding scripts/insat_raft_multiseed.py's reports.",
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
        seed: (args.classical_dir / f"finetuned_s{seed}.json", args.raft_dir / f"raft_s{seed}.json")
        for seed in SEEDS
    }
    complete = {s: p for s, p in found.items() if all(f.exists() for f in p)}
    if not complete:
        print(f"no complete seed pairs ({args.classical_dir} / {args.raft_dir})")
        return 1

    lines: list[str] = [
        "# INSAT RAFT-lite multi-seed replication result",
        "",
        f"Seeds fully scored: {sorted(complete)}. "
        f"Missing: {sorted(set(found) - set(complete)) or 'none'}.",
        "",
    ]

    lines += [
        "## H2-INSAT-RAFT — classical vs RAFT-lite, paired within each seed",
        "",
        "| seed | n | days | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |",
        "|---|---|---|---|---|---|---|",
    ]
    h2: dict[int, dict] = {}
    for seed in sorted(complete):
        classical_path, raft_path = complete[seed]
        merged = relabel(load(classical_path)["samples"], "model", "classical") + relabel(
            load(raft_path)["samples"], "model", "raft"
        )
        row = interval_row(merged, a="classical", b="raft", seed=seed)
        h2[seed] = row
        any_iv = next((v for k, v in row.items() if k != "seed" and v is not None), None)
        lines.append(
            f"| {seed} | {any_iv.n_samples if any_iv else '?'} | "
            f"{any_iv.n_blocks if any_iv else '?'} | "
            + " | ".join(fmt(row[m], 4 if m == "ssim" else 3) for m in METRICS)
            + " |"
        )
    lines.append("")

    if len(h2) >= 2:
        lines += [
            "### Across seeds",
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

    lines += ["## Verdict against the pre-registered acceptance rule", ""]
    if h2:
        psnr_deltas = [h2[s]["psnr"].estimate for s in sorted(h2) if h2[s]["psnr"] is not None]
        all_pos = bool(psnr_deltas) and all(d > 0 for d in psnr_deltas)
        mean_ok = bool(psnr_deltas) and float(np.mean(psnr_deltas)) > 0.07
        lines.append(
            f"**H2-INSAT-RAFT** (classical beats RAFT-lite: all three per-seed PSNR "
            f"deltas positive, mean > +0.07 dB): all positive = {all_pos}, mean = "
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
        "calibrated 95% intervals. Each seed holds its own day-quota split, so "
        "per-seed numbers are not comparable to each other -- only the sign and "
        "the cross-seed aggregate are meaningful. The classical arm's checkpoints "
        "and Farneback samples are frozen, reused from "
        "`reports/insat_multiseed/`, not recomputed here.",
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
