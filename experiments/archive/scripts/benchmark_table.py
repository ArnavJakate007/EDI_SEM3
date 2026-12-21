"""Turn evaluation reports into the three-arm benchmark table, with honest intervals.

Reads one or more reports written by `sattsr evaluate` and prints a markdown table:
each method's absolute score per metric, then the paired margin of the model over each
baseline, every figure carrying a block-bootstrap interval resampled over whole ISO
weeks rather than over scenes or pixels.

It refuses to print a table from a report that was not measured on the test split
unless `--allow-non-test` is passed, and labels the output when it is. The point of
the third split is lost the moment a validation number is printed in the same shape as
a final one.

    python scripts/benchmark_table.py reports/test_clean_classical_s1337.json
    python scripts/benchmark_table.py reports/*.json --out docs/benchmark-table.md
"""

from __future__ import annotations

import argparse
import contextlib
import json
import sys
from pathlib import Path

from sattsr.eval.benchmark import compare, method_table

#: Reported for every method. MAE and RMSE together because they disagree about which
#: pixels matter; PSNR because the literature reports it; SSIM for structure.
METRICS = ("mae", "rmse", "psnr", "ssim")
BASELINES = ("farneback", "linear")
ARROWS = {"mae": "↓", "rmse": "↓", "mse": "↓", "psnr": "↑", "ssim": "↑", "fsim": "↑"}


def _fmt(interval, digits: int = 3) -> str:
    if interval is None:
        return "—"
    return f"{interval.estimate:.{digits}f} [{interval.lo:.{digits}f}, {interval.hi:.{digits}f}]"


def render(report: dict, *, name: str, block: str, seed: int) -> list[str]:
    samples = report.get("samples") or []
    prov = (report.get("config") or {}).get("provenance") or {}
    split = prov.get("split", "unknown")
    methods = report["summary"]["methods"]
    present = [m for m in ("model", *BASELINES) if m in methods]

    lines = [f"### {name}", ""]
    lines.append(
        f"Split: **{split}**"
        + ("" if prov.get("split_is_reportable") else "  — *not a final estimate*")
    )
    # Counted from the samples: the first six test reports recorded n_scored as rows
    # (triplets x methods), which made truncated=False on runs that scored 160 of 468.
    scored = len({row["timestamp"] for row in samples})
    available = prov.get("n_available")
    if available is not None and scored < available:
        lines.append(f"Truncated: {scored} of {available} triplets scored.")
    if prov.get("git_commit"):
        lines.append(
            f"Code: `{prov['git_commit'][:12]}`  "
            f"Weights: `{(prov.get('checkpoint_sha256') or '')[:12]}`"
        )
    lines.append("")

    table = method_table(samples, metrics=METRICS, methods=present, block=block)
    header = (
        "| method | "
        + " | ".join(f"{m.upper()} {ARROWS.get(m, '')}".strip() for m in METRICS)
        + " | blocks |"
    )
    lines += [header, "|" + "---|" * (len(METRICS) + 2)]
    for m in present:
        row = table[m]
        any_interval = next((v for v in row.values() if v is not None), None)
        cells = " | ".join(_fmt(row[k], 4 if k == "ssim" else 3) for k in METRICS)
        blocks = any_interval.n_blocks if any_interval else 0
        lines.append(f"| {m} | {cells} | {blocks} |")
    lines.append("")

    lines += [
        "| margin (model over) | " + " | ".join(f"{m.upper()}" for m in METRICS) + " | separable |",
        "|" + "---|" * (len(METRICS) + 2),
    ]
    for baseline in [b for b in BASELINES if b in methods]:
        cells, verdicts = [], []
        for metric in METRICS:
            try:
                interval = compare(
                    samples, metric=metric, a="model", b=baseline, block=block, seed=seed
                )
            except ValueError:
                cells.append("—")
                continue
            cells.append(_fmt(interval, 4 if metric == "ssim" else 3))
            verdicts.append(interval.excludes_zero)
        verdict = (
            ("yes" if all(verdicts) else "partly" if any(verdicts) else "no") if verdicts else "—"
        )
        lines.append(f"| {baseline} | " + " | ".join(cells) + f" | {verdict} |")
    lines += [
        "",
        "Positive margin always means the model is better, including for the "
        "lower-is-better metrics. Intervals are percentile block bootstrap over "
        f"whole ISO {block}s.",
    ]
    thin = next(
        (v for row in table.values() for v in row.values() if v is not None and v.too_few_blocks),
        None,
    )
    if thin is not None:
        lines.append(
            f"**{thin.n_blocks} blocks only.** A percentile bootstrap cannot resolve a "
            "2.5% tail from this few resampling units, so read these as indicative "
            "spreads, not calibrated 95% intervals, and do not read 'separable' as a "
            "p-value. Scoring the full split rather than a --limit subset is the fix."
        )
    lines.append("")
    return lines


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "reports", nargs="+", type=Path, help="Report JSONs written by `sattsr evaluate`."
    )
    ap.add_argument(
        "--block",
        default="week",
        choices=["day", "week"],
        help="Resampling unit for the bootstrap. Match the split's unit.",
    )
    ap.add_argument(
        "--seed",
        type=int,
        default=1337,
        help="Bootstrap seed, so a printed interval is reproducible.",
    )
    ap.add_argument(
        "--out", type=Path, default=None, help="Write markdown here as well as to stdout."
    )
    ap.add_argument(
        "--allow-non-test",
        action="store_true",
        help="Render reports not measured on the test split, clearly "
        "labelled. Without this they are skipped.",
    )
    args = ap.parse_args()

    # The table carries arrows and em-dashes, and a Windows console defaults to
    # cp1252, which cannot encode them. Writing the markdown but crashing on the
    # print would be a confusing way to lose a benchmark.
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")

    lines: list[str] = []
    skipped: list[str] = []
    for path in args.reports:
        report = json.loads(path.read_text(encoding="utf-8"))
        prov = (report.get("config") or {}).get("provenance") or {}
        if not prov.get("split_is_reportable") and not args.allow_non_test:
            skipped.append(f"{path.name} (split={prov.get('split', 'unrecorded')})")
            continue
        lines += render(report, name=path.stem, block=args.block, seed=args.seed)

    if skipped:
        note = (
            "Skipped, not measured on the test split: "
            + ", ".join(skipped)
            + ". Pass --allow-non-test to render anyway."
        )
        print(note)
        if not lines:
            return 1
    text = "\n".join(lines)
    print(text)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text + "\n", encoding="utf-8", newline="\n")
        print(f"\nwritten to {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
