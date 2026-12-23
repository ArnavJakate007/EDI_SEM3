"""
Generate figures for README.md from reports/ data.
Outputs: docs/figures/mae_bar.png, docs/figures/mae_per_seed.png, docs/figures/pipeline.svg
Run: python scripts/make_readme_figures.py
"""

import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).parent.parent
REPORTS = REPO_ROOT / "reports"
OUT = REPO_ROOT / "docs" / "figures"

# --- colour-blind-safe palette (Wong 2011) ---
BLUE = "#0072B2"
ORANGE = "#E69F00"
GREEN = "#009E73"
VERMILLION = "#D55E00"

METHODS = ["linear", "farneback", "model"]
LABELS = {"linear": "Linear blend", "farneback": "Farneback (baseline)", "model": "SatTSR model"}
COLORS = {"linear": ORANGE, "farneback": VERMILLION, "model": BLUE}


def _load_mae(report_path: Path, method: str) -> float:
    """Return MAE in kelvin for one method from a report JSON."""
    d = json.loads(report_path.read_text())
    return float(d["summary"]["overall"][method]["mae"])


def _mae_across_seeds(report_dir: Path, pattern: str, seeds: list[int]) -> dict[str, list[float]]:
    """Collect per-seed MAE for each method."""
    result: dict[str, list[float]] = {m: [] for m in METHODS}
    for seed in seeds:
        path = report_dir / (pattern % seed)
        if not path.exists():
            print(f"ERROR: missing report {path}", file=sys.stderr)
            sys.exit(1)
        for m in METHODS:
            result[m].append(_load_mae(path, m))
    return result


def make_mae_bar() -> None:
    """Bar chart: mean MAE ± range for linear / Farneback / model (1-min task)."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import numpy as np
    except ImportError:
        print("ERROR: matplotlib not installed — cannot generate mae_bar.png", file=sys.stderr)
        sys.exit(1)

    seeds = [1337, 2024, 7]
    report_dir = REPORTS / "h1_1min"
    pattern = "test_clean_classical_1min_s%d.json"

    per_seed = _mae_across_seeds(report_dir, pattern, seeds)

    means = {m: float(np.mean(per_seed[m])) for m in METHODS}
    lows = {m: float(np.min(per_seed[m])) for m in METHODS}
    highs = {m: float(np.max(per_seed[m])) for m in METHODS}

    fig, ax = plt.subplots(figsize=(6, 4), dpi=150)

    x = np.arange(len(METHODS))
    bars = ax.bar(
        x,
        [means[m] for m in METHODS],
        color=[COLORS[m] for m in METHODS],
        width=0.5,
        zorder=2,
    )
    # error bars: show min/max range across 3 seeds
    ax.errorbar(
        x,
        [means[m] for m in METHODS],
        yerr=[
            [means[m] - lows[m] for m in METHODS],
            [highs[m] - means[m] for m in METHODS],
        ],
        fmt="none",
        color="black",
        capsize=5,
        linewidth=1.5,
        zorder=3,
    )

    ax.set_xticks(x)
    ax.set_xticklabels([LABELS[m] for m in METHODS], fontsize=10)
    ax.set_ylabel("MAE (K)", fontsize=11)
    ax.set_title(
        "1-minute GOES-19 interpolation — mean MAE across 3 seeds\n"
        "(error bars: seed range, 3 273 test triplets per seed, 11 held-out weeks)",
        fontsize=9,
    )
    ax.set_ylim(0, max(highs.values()) * 1.25)
    ax.yaxis.grid(True, linestyle="--", alpha=0.5, zorder=0)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)

    # value labels on bars
    for bar, m in zip(bars, METHODS):
        ax.text(
            bar.get_x() + bar.get_width() / 2,
            bar.get_height() + 0.004,
            f"{means[m]:.3f} K",
            ha="center",
            va="bottom",
            fontsize=9,
        )

    OUT.mkdir(parents=True, exist_ok=True)
    out_path = OUT / "mae_bar.png"
    fig.tight_layout()
    fig.savefig(out_path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    size_kb = out_path.stat().st_size / 1024
    print(f"wrote {out_path}  ({size_kb:.0f} KB)")
    if size_kb > 500:
        print("WARNING: file exceeds 500 KB target", file=sys.stderr)


def make_per_seed_mae() -> None:
    """Per-seed dot plot for the 1-min task. s1337 shown hollow (checkpoint unverifiable)."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        import numpy as np
    except ImportError:
        print("ERROR: matplotlib not installed", file=sys.stderr)
        sys.exit(1)

    seeds = [1337, 2024, 7]
    report_dir = REPORTS / "h1_1min"
    pattern = "test_clean_classical_1min_s%d.json"
    per_seed = _mae_across_seeds(report_dir, pattern, seeds)

    fig, ax = plt.subplots(figsize=(6, 3.5), dpi=150)

    x = np.arange(len(METHODS))
    # per-seed markers: s1337 hollow circle, s2024 filled triangle, s7 filled square
    seed_styles = {
        1337: dict(
            marker="o",
            facecolors="none",
            edgecolors="#c0392b",
            s=70,
            label="s1337 (ckpt unverifiable)",
            linewidths=1.5,
        ),
        2024: dict(marker="^", facecolors="#2980b9", edgecolors="#2980b9", s=70, label="s2024"),
        7: dict(marker="s", facecolors="#27ae60", edgecolors="#27ae60", s=60, label="s7"),
    }

    for i, seed in enumerate(seeds):
        for j, m in enumerate(METHODS):
            kw = dict(seed_styles[seed])
            ax.scatter(j, per_seed[m][i], zorder=3, **kw)
        # clear label after first use so legend has one entry per seed
        seed_styles[seed]["label"] = "_nolegend_"

    # re-plot with real labels for legend
    for seed, style in zip(
        seeds,
        [
            dict(marker="o", facecolors="none", edgecolors="#c0392b", s=70, linewidths=1.5),
            dict(marker="^", facecolors="#2980b9", edgecolors="#2980b9", s=70),
            dict(marker="s", facecolors="#27ae60", edgecolors="#27ae60", s=60),
        ],
    ):
        ax.scatter(
            [], [], label=f"s{seed}" + (" ⚠ ckpt overwritten" if seed == 1337 else ""), **style
        )

    ax.set_xticks(x)
    ax.set_xticklabels([LABELS[m] for m in METHODS], fontsize=10)
    ax.set_ylabel("MAE (K)", fontsize=11)
    ax.set_title(
        "Per-seed MAE — 1-minute GOES-19 (3 273 test triplets per seed)\n"
        "hollow ○ = s1337, checkpoint overwritten 2026-12-21, cannot re-verify",
        fontsize=8.5,
    )
    ax.yaxis.grid(True, linestyle="--", alpha=0.5, zorder=0)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(fontsize=8.5, framealpha=0.8)

    OUT.mkdir(parents=True, exist_ok=True)
    out_path = OUT / "mae_per_seed.png"
    fig.tight_layout()
    fig.savefig(out_path, dpi=150, bbox_inches="tight")
    plt.close(fig)
    size_kb = out_path.stat().st_size / 1024
    print(f"wrote {out_path}  ({size_kb:.0f} KB)")


def make_pipeline_svg() -> None:
    """Minimal pipeline diagram as SVG (no external deps)."""
    OUT.mkdir(parents=True, exist_ok=True)
    svg = """\
<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 220" width="820" height="220"
     role="img" aria-label="SatTSR pipeline: two real frames go into IFNet to produce a synthesised middle frame and synthetic flag, plus an optional uncertainty map from variance-head checkpoints only">
  <title>SatTSR inference pipeline</title>
  <desc>Two real brightness-temperature frames (t minus 1 min and t plus 1 min) are
  fed into IFNet, a coarse-to-fine optical-flow interpolator. IFNet outputs a
  synthesised frame at time t and a synthetic=1 provenance flag written into the
  output NetCDF. A per-pixel uncertainty map is produced only by checkpoints
  trained with the optional variance head.</desc>

  <style>
    text { font-family: "Segoe UI", Arial, sans-serif; }
    .box { rx: 8; ry: 8; }
    .arrow-line { stroke: #555; stroke-width: 2; fill: none; }
    .arrow-head { fill: #555; }
  </style>

  <!-- Frame A -->
  <rect class="box" x="20" y="60" width="130" height="100" fill="#D6EAF8" stroke="#2980B9" stroke-width="1.5"/>
  <text x="85" y="98" text-anchor="middle" font-size="12" font-weight="bold" fill="#154360">Frame A</text>
  <text x="85" y="116" text-anchor="middle" font-size="10" fill="#1a5276">t − 1 min</text>
  <text x="85" y="132" text-anchor="middle" font-size="9" fill="#555">real BT (K)</text>

  <!-- Frame B -->
  <rect class="box" x="20" y="175" width="130" height="30" fill="none" stroke="none"/>
  <!-- second input frame shown stacked below -->
  <rect class="box" x="20" y="175" width="130" height="0" fill="none"/>
  <!-- Actually let's put frame B at same y, side label -->

  <!-- Arrow A to IFNet -->
  <line class="arrow-line" x1="150" y1="110" x2="210" y2="110"/>
  <polygon class="arrow-head" points="210,105 220,110 210,115"/>

  <!-- Frame B — lower input -->
  <rect class="box" x="20" y="175" width="130" height="0" fill="none"/>
  <!-- reposition: put frame B below frame A -->
  <rect class="box" x="20" y="165" width="130" height="45" fill="#D5F5E3" stroke="#27AE60" stroke-width="1.5"/>
  <text x="85" y="185" text-anchor="middle" font-size="12" font-weight="bold" fill="#145A32">Frame B</text>
  <text x="85" y="200" text-anchor="middle" font-size="10" fill="#1D6A39">t + 1 min</text>

  <!-- Arrow B to IFNet -->
  <line class="arrow-line" x1="150" y1="187" x2="210" y2="145"/>
  <polygon class="arrow-head" points="206,138 215,143 208,149"/>

  <!-- IFNet box -->
  <rect class="box" x="220" y="70" width="160" height="120" fill="#FEF9E7" stroke="#F39C12" stroke-width="2"/>
  <text x="300" y="108" text-anchor="middle" font-size="13" font-weight="bold" fill="#7D6608">IFNet</text>
  <text x="300" y="126" text-anchor="middle" font-size="9.5" fill="#7D6608">coarse-to-fine</text>
  <text x="300" y="142" text-anchor="middle" font-size="9.5" fill="#7D6608">optical-flow</text>
  <text x="300" y="158" text-anchor="middle" font-size="9.5" fill="#7D6608">interpolator</text>
  <text x="300" y="176" text-anchor="middle" font-size="8.5" fill="#999">(RIFE-style)</text>

  <!-- Arrow IFNet to outputs -->
  <line class="arrow-line" x1="380" y1="130" x2="440" y2="90"/>
  <polygon class="arrow-head" points="436,83 445,88 438,95"/>
  <line class="arrow-line" x1="380" y1="130" x2="440" y2="130" stroke-dasharray="5 4"/>
  <polygon class="arrow-head" points="440,125 450,130 440,135"/>
  <line class="arrow-line" x1="380" y1="130" x2="440" y2="170"/>
  <polygon class="arrow-head" points="436,164 445,170 438,176"/>

  <!-- Output 1: synth frame -->
  <rect class="box" x="450" y="55" width="150" height="55" fill="#FDEDEC" stroke="#E74C3C" stroke-width="1.5"/>
  <text x="525" y="78" text-anchor="middle" font-size="11" font-weight="bold" fill="#7B241C">Synth frame</text>
  <text x="525" y="94" text-anchor="middle" font-size="9.5" fill="#7B241C">brightness temp. at t</text>
  <text x="525" y="107" text-anchor="middle" font-size="9" fill="#999">(NetCDF + synthetic=1)</text>

  <!-- Output 2: uncertainty -->
  <rect class="box" x="450" y="118" width="150" height="50" fill="#F9F0FF" stroke="#8E44AD" stroke-width="1.5" stroke-dasharray="5 4"/>
  <text x="525" y="140" text-anchor="middle" font-size="11" font-weight="bold" fill="#4A235A">Uncertainty (optional)</text>
  <text x="525" y="156" text-anchor="middle" font-size="9" fill="#4A235A">variance-head models only</text>

  <!-- Output 3: synthetic flag -->
  <rect class="box" x="450" y="176" width="150" height="38" fill="#EBF5FB" stroke="#2E86C1" stroke-width="1.5"/>
  <text x="525" y="195" text-anchor="middle" font-size="11" font-weight="bold" fill="#1A5276">synthetic = 1</text>
  <text x="525" y="208" text-anchor="middle" font-size="9" fill="#555">provenance flag</text>

  <!-- Caption area -->
  <text x="410" y="218" text-anchor="middle" font-size="8.5" fill="#888">
    Real frames: GOES-19 Band 13, 10.3 µm. Output NetCDF marks every synthesised frame synthetic=1.
  </text>
</svg>
"""
    out_path = OUT / "pipeline.svg"
    out_path.write_text(svg, encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024
    print(f"wrote {out_path}  ({size_kb:.0f} KB)")


if __name__ == "__main__":
    import argparse

    ap = argparse.ArgumentParser(
        description="Generate README figures (mae_bar.png, pipeline.svg) from reports/ data."
    )
    ap.parse_args()

    missing = []
    for seed in [1337, 2024, 7]:
        p = REPORTS / "h1_1min" / f"test_clean_classical_1min_s{seed}.json"
        if not p.exists():
            missing.append(str(p))
    if missing:
        print("ERROR: missing required report files:", file=sys.stderr)
        for m in missing:
            print(f"  {m}", file=sys.stderr)
        sys.exit(1)

    make_mae_bar()
    make_per_seed_mae()
    make_pipeline_svg()
    print("done — figures written to docs/figures/")
