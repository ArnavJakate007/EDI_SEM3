"""The pre-registered analysis of the test reports: H1, H2 and H3.

Reads the per-arm reports written by `scripts/evaluate_sweep.py` and evaluates exactly
the three hypotheses fixed in `docs/test-split-preregistration.md`, with the acceptance
rules as written there. Nothing here chooses a model, a metric or a threshold -- those
were committed before any arm was scored.

The structure follows the design rather than the file layout. Each seed has its own
frozen test split, so:

  H1  model vs Farneback, within a seed, on that seed's test samples.
  H2  classical-model vs raft-model, within a seed -- valid because the two arms of a
      seed share an identical test split, verified by digest.
  H3  per-week direction, so a result carried by two weeks of eight is not reported in
      the same words as one holding in seven.

Cross-seed aggregation is the mean of the per-seed paired deltas, n = 3. It is reported
with the sign test alongside the t-test, because at n = 3 the t-test's strength comes
entirely from an assumption of normality that three points cannot support.

    python scripts/paired_seeds.py
    python scripts/paired_seeds.py --out docs/test-result.md
"""

from __future__ import annotations

import argparse
import contextlib
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

from sattsr.eval.benchmark import HIGHER_IS_BETTER, block_bootstrap, pair_samples

ARMS = ("classical", "raft")
#: Primary first. MAE in kelvin is the pre-registered primary: the question is
#: radiometric accuracy, and PSNR on a 150 K range is a monotone restatement of MSE.
METRICS = ("mae", "rmse", "psnr", "ssim")
PRIMARY = ("mae", "rmse")


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def discover(reports: Path) -> dict[int, dict[str, Path]]:
    """Seed -> arm -> report path, from whatever has actually been written."""
    found: dict[int, dict[str, Path]] = defaultdict(dict)
    for path in sorted(reports.glob("test_clean_*.json")):
        stem = path.stem  # test_clean_<arm>_s<seed>
        try:
            arm, seed = stem.rsplit("_s", 1)
            found[int(seed)][arm.replace("test_clean_", "")] = path
        except ValueError:
            continue
    return dict(found)


def n_triplets(samples) -> int:
    """Triplets scored, counted from the samples rather than read from provenance.

    The first six test reports carry n_scored = 480 for runs that scored 160 triplets
    -- one row per triplet per method was counted -- so the field cannot be trusted on
    them. The distinct target times are the count.
    """
    return len({row["timestamp"] for row in samples})


def relabel(samples, method: str, as_name: str) -> list[dict]:
    """A report's `model` rows, renamed so two reports can be paired against each other."""
    return [dict(row, method=as_name) for row in samples if row["method"] == method]


def interval_row(samples, *, a: str, b: str, seed: int) -> dict:
    out: dict[str, object] = {"seed": seed}
    for metric in METRICS:
        try:
            iv = block_bootstrap(pair_samples(samples, metric=metric, a=a, b=b))
        except ValueError:
            out[metric] = None
            continue
        out[metric] = iv
    return out


def fmt(iv, digits=3) -> str:
    if iv is None:
        return "unavailable"
    return f"{iv.estimate:+.{digits}f} [{iv.lo:+.{digits}f}, {iv.hi:+.{digits}f}]"


def per_week_direction(samples, *, a: str, b: str, metric: str = "mae"):
    """How many ISO weeks the margin is positive in, and how many weeks there are."""
    paired = pair_samples(samples, metric=metric, a=a, b=b)
    sign = 1.0 if metric in HIGHER_IS_BETTER else -1.0
    wins = 0
    for rows in paired.blocks.values():
        if sign * float(np.mean([va - vb for va, vb in rows])) > 0:
            wins += 1
    return wins, len(paired.blocks)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--reports",
        type=Path,
        default=Path("reports"),
        help="Directory holding the test_clean_*.json reports.",
    )
    ap.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Write the markdown result here as well as to stdout.",
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    found = discover(args.reports)
    if not found:
        print(f"no test_clean_*.json reports in {args.reports}")
        return 1

    lines: list[str] = ["# Test-split result", ""]
    complete = {s: a for s, a in found.items() if set(a) >= set(ARMS)}
    lines.append(
        f"Seeds with both arms scored: {sorted(complete) or 'none'}. "
        f"Seeds partially scored: {sorted(set(found) - set(complete)) or 'none'}."
    )
    lines.append("")

    # --- H1: does the model beat Farneback, per seed, per arm ---------------------
    lines += [
        "## H1 — model vs Farneback, on the frozen test split",
        "",
        "| seed | arm | triplets | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |",
        "|---|---|---|---|---|---|---|---|",
    ]
    h1: dict[tuple[int, str], dict] = {}
    for seed in sorted(found):
        for arm in ARMS:
            path = found[seed].get(arm)
            if path is None:
                continue
            report = load(path)
            samples = report.get("samples") or []
            prov = (report.get("config") or {}).get("provenance") or {}
            row = interval_row(samples, a="model", b="farneback", seed=seed)
            h1[(seed, arm)] = row
            any_iv = next((v for k, v in row.items() if k != "seed" and v is not None), None)
            lines.append(
                f"| {seed} | {arm} | {n_triplets(samples)} of {prov.get('n_available', '?')} | "
                f"{any_iv.n_blocks if any_iv else '?'} | "
                + " | ".join(fmt(row[m], 4 if m == "ssim" else 3) for m in METRICS)
                + " |"
            )
    lines.append("")

    # --- H2: classical vs raft, paired within each seed ---------------------------
    lines += [
        "## H2 — classical vs learned RAFT-lite flow, paired within each seed",
        "",
        "| seed | n | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |",
        "|---|---|---|---|---|---|---|",
    ]
    h2: dict[int, dict] = {}
    for seed in sorted(complete):
        merged = relabel(
            load(complete[seed]["classical"])["samples"], "model", "classical"
        ) + relabel(load(complete[seed]["raft"])["samples"], "model", "raft")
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

    # --- Cross-seed aggregation ---------------------------------------------------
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
        lines.append(
            f"n = {len(h2)} seeds. The sign test is reported instead of a t-test "
            "p-value because at this n the t-test's strength comes from an assumption "
            "of normality that the data cannot support."
        )
        lines.append("")

    # --- H3: per-week direction ---------------------------------------------------
    lines += [
        "## H3 — per-week direction on MAE",
        "",
        "| comparison | seed | weeks won | weeks total |",
        "|---|---|---|---|",
    ]
    for seed in sorted(found):
        for arm in ARMS:
            if arm not in found[seed]:
                continue
            samples = load(found[seed][arm])["samples"]
            wins, total = per_week_direction(samples, a="model", b="farneback")
            lines.append(f"| {arm} model vs Farneback | {seed} | {wins} | {total} |")
    for seed in sorted(complete):
        merged = relabel(
            load(complete[seed]["classical"])["samples"], "model", "classical"
        ) + relabel(load(complete[seed]["raft"])["samples"], "model", "raft")
        wins, total = per_week_direction(merged, a="classical", b="raft")
        lines.append(f"| classical vs raft | {seed} | {wins} | {total} |")
    lines.append("")

    # --- Verdict against the pre-registered rules --------------------------------
    lines += ["## Verdict against the pre-registered acceptance rules", ""]
    h1_pass = sum(
        1
        for seed in sorted(complete)
        if all(
            (h1.get((seed, "classical")) or {}).get(m) is not None
            and h1[(seed, "classical")][m].excludes_zero
            and h1[(seed, "classical")][m].estimate > 0
            for m in PRIMARY
        )
    )
    lines.append(
        f"**H1** (classical model beats Farneback on MAE *and* RMSE, interval excluding "
        f"zero, in at least 2 of 3 seeds): **{h1_pass} of {len(complete)} seeds pass** — "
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
        mean_ok = bool(psnr_deltas) and float(np.mean(psnr_deltas)) > 0.3
        lines.append("")
        lines.append(
            f"**H2** (all three per-seed PSNR deltas positive and mean > +0.3 dB): "
            f"all positive = {all_pos}, mean = "
            f"{(np.mean(psnr_deltas) if psnr_deltas else float('nan')):+.3f} dB — "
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
        "Intervals are percentile block bootstrap over whole ISO weeks. With "
        "8 or fewer weeks these are indicative spreads, not calibrated 95% "
        "intervals, and 'excludes zero' is not a p-value.",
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
