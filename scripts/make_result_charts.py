"""Draw the README result charts from the tracked files under docs/results/.

Needs no checkpoint, data or untracked report, so it runs in a fresh clone:

    python scripts/make_result_charts.py
"""

from __future__ import annotations

import argparse
import json

import matplotlib.pyplot as plt
import numpy as np
from figure_style import (
    BACKGROUND,
    FARNEBACK,
    LINEAR,
    MUTED,
    ORANGE,
    RESULTS,
    SATTSR,
    TEAL,
    TEXT,
    TVL1,
    apply_style,
    save,
)

SEEDS = (1337, 2024, 7)
METHODS = (
    ("linear", "Linear", LINEAR),
    ("farneback", "Farneback", FARNEBACK),
    ("tvl1", "TV-L1", TVL1),
    ("model", "SatTSR", SATTSR),
)
#: Seed whose checkpoint was overwritten: its recorded value is drawn hollow.
UNVERIFIABLE = {("h1_1min__test_clean_classical_1min", 1337)}


def run(stem: str) -> dict:
    return json.loads((RESULTS / "runs" / f"{stem}.json").read_text(encoding="utf-8"))


def seeds_of(stem: str) -> list[dict]:
    return [run(f"{stem}_s{seed}") for seed in SEEDS]


def model_comparison() -> None:
    """MAE, RMSE and PSNR of every method, one row per experiment, axes from zero."""
    tvl1 = run("h1prime__baseline_tvl1")["mean_metrics"]["tvl1"]
    rows = (
        ("H1-1min  ·  1-minute GOES-19  ·  3,273 triplets", "h1_1min__test_clean_classical_1min"),
        ("H1′  ·  10-minute mesoscale GOES-19  ·  356 triplets", "h1prime__test_clean_classical"),
    )
    metrics = (
        ("mae", "MAE (K)  lower is better"),
        ("rmse", "RMSE (K)  lower is better"),
        ("psnr", "PSNR (dB)  higher is better"),
    )
    fig = plt.figure(figsize=(8.8, 7.6), layout="constrained")
    fig.suptitle(
        "Every method on the same held-out frames", color=TEXT, fontsize=14, fontweight="bold"
    )
    for sub, (heading, stem) in zip(fig.subfigures(2, 1), rows, strict=True):
        sub.set_facecolor(BACKGROUND)
        sub.suptitle(heading, color=TEAL, fontsize=11.5)
        runs = seeds_of(stem)
        for ax, (metric, label) in zip(sub.subplots(1, 3), metrics, strict=True):
            names, values, colours, dots = [], [], [], []
            for key, name, colour in METHODS:
                if key == "tvl1":
                    if not stem.startswith("h1prime"):
                        continue
                    per_seed = [tvl1[metric]]
                elif key == "model":
                    per_seed = [r["summary"]["overall"][key][metric] for r in runs]
                else:
                    per_seed = [runs[0]["summary"]["overall"][key][metric]]
                names.append(name)
                values.append(float(np.mean(per_seed)))
                colours.append(colour)
                dots.append(per_seed if key == "model" else [])
            x = np.arange(len(names))
            ax.bar(x, values, width=0.68, color=colours)
            for i, (value, per_seed) in enumerate(zip(values, dots, strict=True)):
                text = f"{value:.1f}" if metric == "psnr" else f"{value:.3f}"
                ax.annotate(
                    text,
                    (i, value),
                    xytext=(0, 3),
                    textcoords="offset points",
                    ha="center",
                    fontsize=9.5,
                    color=TEXT,
                )
                if per_seed:
                    ax.plot([i] * len(per_seed), per_seed, "o", ms=3.5, color=TEXT)
            ax.set_xticks(x, names, rotation=35, ha="right", fontsize=9.5)
            ax.set_ylim(0, max(values) * 1.18)
            ax.set_title(label, fontsize=10)
            ax.grid(axis="x", visible=False)
    fig.text(
        0.5,
        -0.02,
        "SatTSR bars are the mean of seeds 1337, 2024 and 7; dots are the seeds. "
        "TV-L1 was scored on H1′ only.",
        ha="center",
        color=MUTED,
        fontsize=9,
    )
    save(fig, "results/model-comparison.png")


def seed_consistency() -> None:
    """Per-seed MAE margin over Farneback with 95% week-block intervals."""
    panels = (
        (
            "H1 as run  ·  10-minute test  ·  REJECTED (1 of 3 seeds)",
            "test_10min__test_clean_classical",
            ORANGE,
        ),
        (
            "H1 re-run, protocol-corrected  ·  post-hoc, verdict unchanged",
            "test_fixed__test_clean_classical",
            MUTED,
        ),
        (
            "H1′  ·  10-minute mesoscale  ·  accepted (3 of 3)",
            "h1prime__test_clean_classical",
            TEAL,
        ),
        (
            "H1-1min  ·  1-minute  ·  accepted (s1337 checkpoint overwritten)",
            "h1_1min__test_clean_classical_1min",
            TEAL,
        ),
    )
    fig, axes = plt.subplots(4, 1, figsize=(8.8, 7.6), sharex=True, layout="constrained")
    fig.suptitle("SatTSR minus Farneback, per training seed", fontsize=14, fontweight="bold")
    for ax, (title, stem, colour) in zip(axes, panels, strict=True):
        for y, (seed, data) in enumerate(zip(SEEDS, seeds_of(stem), strict=True)):
            ci = data["intervals"]["mae_vs_farneback"]
            ax.plot([ci["lo"], ci["hi"]], [y, y], color=SATTSR, lw=2)
            hollow = (stem, seed) in UNVERIFIABLE
            ax.plot(
                ci["estimate"],
                y,
                "o",
                ms=8,
                color=BACKGROUND if hollow else SATTSR,
                mec=SATTSR,
                mew=2,
            )
            ax.annotate(
                f"{ci['estimate']:+.3f} K",
                (ci["hi"], y),
                xytext=(8, 0),
                textcoords="offset points",
                va="center",
                fontsize=9.5,
            )
        ax.axvline(0, color=TEXT, lw=1, ls="--")
        ax.set_yticks(range(3), [f"seed {s}" for s in SEEDS], fontsize=9.5)
        ax.set_ylim(2.6, -0.6)
        ax.set_title(title, fontsize=10.5, color=colour, loc="left")
        ax.grid(axis="y", visible=False)
    axes[-1].set_xlim(-0.27, 0.34)
    axes[-1].set_xlabel(
        "MAE margin in kelvin  ·  right of zero = SatTSR has the lower error\n"
        "bars: 95% block-bootstrap interval (week blocks)"
    )
    save(fig, "results/seed-consistency.png")


def improvement() -> None:
    """PSNR margin over each baseline, per experiment, including the rejected one."""
    studies = (
        ("H1-1min\n1-minute, accepted", "h1_1min__test_clean_classical_1min"),
        ("H1′\n10-min mesoscale, accepted", "h1prime__test_clean_classical"),
        ("H1 as run\n10-minute, REJECTED", "test_10min__test_clean_classical"),
    )
    fig, axes = plt.subplots(
        1, 2, figsize=(8.8, 4.2), sharey=True, sharex=True, layout="constrained"
    )
    fig.suptitle("PSNR margin of SatTSR over each baseline (dB)", fontsize=14, fontweight="bold")
    for ax, (other, name, colour) in zip(
        axes,
        (("linear", "over linear blending", LINEAR), ("farneback", "over Farneback", FARNEBACK)),
        strict=True,
    ):
        for y, (_, stem) in enumerate(studies):
            margins = []
            for data in seeds_of(stem):
                overall = data["summary"]["overall"]
                margins.append(overall["model"]["psnr"] - overall[other]["psnr"])
            mean = float(np.mean(margins))
            ax.barh(y, mean, height=0.5, color=colour)
            ax.plot(margins, [y] * 3, "o", ms=5, color=TEXT, mec=BACKGROUND, mew=1)
            ax.annotate(
                f"mean {mean:+.2f}",
                (max(*margins, mean), y),
                xytext=(8, 0),
                textcoords="offset points",
                va="center",
                fontsize=9.5,
            )
        ax.axvline(0, color=TEXT, lw=1)
        ax.set_title(name, fontsize=11)
        ax.grid(axis="y", visible=False)
    axes[0].set_yticks(range(len(studies)), [label for label, _ in studies], fontsize=9.5)
    axes[0].set_ylim(len(studies) - 0.5, -0.5)
    axes[0].set_xlim(-1.5, 10.5)
    fig.supxlabel(
        "dots: seeds 1337, 2024, 7  ·  difference of per-run mean PSNR  ·  "
        "do not compare rows: different test sets",
        color=MUTED,
        fontsize=9,
    )
    save(fig, "results/performance-improvement.png")


def uncertainty() -> None:
    """Reliability diagrams from the recorded calibration bins."""
    fig, axes = plt.subplots(
        1, 3, figsize=(8.8, 3.9), sharex=True, sharey=True, layout="constrained"
    )
    fig.suptitle(
        "Predicted uncertainty against actual error  ·  160 test triplets per seed",
        fontsize=13,
        fontweight="bold",
    )
    records = [
        json.loads((RESULTS / "calibration" / f"cal_s{seed}.json").read_text("utf-8"))
        for seed in SEEDS
    ]
    # One square range that holds every recorded bin, so no point is cut off.
    top = 1.05 * max(
        max(b["predicted"], b["observed"])
        for data in records
        for stratum in ("all", "convective")
        for b in data[stratum]["bins"]
    )
    for ax, seed, data in zip(axes, SEEDS, records, strict=True):
        ax.plot([0, top], [0, top], color=MUTED, lw=1, ls="--")
        for stratum, label, colour, marker in (
            ("all", "all pixels", TEAL, "o"),
            ("convective", "cold cloud (< 235 K)", TEXT, "^"),
        ):
            bins = data[stratum]["bins"]
            ax.plot(
                [b["predicted"] for b in bins],
                [b["observed"] for b in bins],
                marker=marker,
                ms=4.5,
                lw=1.6,
                color=colour,
                label=label,
            )
        z, err = data["all"]["z_spread"], data["all"]["calibration_error"]
        passes = 0.90 <= z <= 1.10 and err < 0.20
        ax.set_title(
            f"seed {seed}: {'meets rule' if passes else 'misses rule'}",
            fontsize=11,
            color=TEAL if passes else ORANGE,
        )
        ax.text(
            0.04,
            0.96,
            f"z-spread {z:.3f}\ncal. error {err:.3f} K",
            transform=ax.transAxes,
            va="top",
            fontsize=9.5,
        )
        ax.set_aspect("equal")
        ax.set_xlim(0, top)
        ax.set_ylim(0, top)
        ax.set_xlabel("predicted σ (K)")
    axes[0].set_ylabel("observed RMSE (K)")
    axes[2].legend(loc="lower right", fontsize=8.5)
    fig.supxlabel(
        "dashed: perfect calibration  ·  rule: z-spread in [0.90, 1.10] and "
        "calibration error < 0.20 K, all pixels",
        color=MUTED,
        fontsize=9,
    )
    save(fig, "results/uncertainty-calibration.png")


def main() -> None:
    argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    ).parse_args()
    apply_style()
    model_comparison()
    seed_consistency()
    improvement()
    uncertainty()


if __name__ == "__main__":
    main()
