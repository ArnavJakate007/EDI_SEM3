"""Generate the data figures for the SatTSR IEEE paper.

Every number plotted here is copied from the pre-registered result documents
(summarised in docs/report/SatTSR_EDI_Report.docx, Chapter 12) or read from the
real Cyclone Fani holdout run (runs/insat-cyclone-fani). Nothing is simulated.

    .venv/Scripts/python.exe docs/paper/make_figures.py
"""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).resolve().parent / "figures"
OUT.mkdir(exist_ok=True)

# Validated categorical palette (dataviz reference instance, light mode).
BLUE, ORANGE, AQUA, YELLOW = "#257de0", "#f47230", "#00b894", "#f2a600"
INK, INK2, GRID = "#191919", "#666666", "#d9d9d9"
COL_W = 3.45  # IEEE single column, inches
FULL_W = 7.16  # IEEE double column, inches

plt.rcParams.update(
    {
        "font.family": "serif",
        "font.serif": ["Times New Roman", "Times", "DejaVu Serif"],
        "mathtext.fontset": "stix",
        "font.size": 7.5,
        "axes.titlesize": 7.5,
        "axes.labelsize": 7.5,
        "xtick.labelsize": 7,
        "ytick.labelsize": 7,
        "legend.fontsize": 6.8,
        "axes.edgecolor": INK2,
        "axes.labelcolor": INK,
        "xtick.color": INK2,
        "ytick.color": INK2,
        "axes.linewidth": 0.6,
        "xtick.major.width": 0.6,
        "ytick.major.width": 0.6,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "axes.grid.axis": "y",
        "grid.color": GRID,
        "grid.linewidth": 0.5,
        "axes.axisbelow": True,
        "savefig.bbox": "tight",
        "savefig.pad_inches": 0.02,
        "hatch.linewidth": 0.6,
        "svg.fonttype": "none",
    }
)


def save(fig, name: str) -> None:
    fig.savefig(OUT / f"{name}.svg")
    fig.savefig(OUT / f"{name}.png", dpi=300)
    plt.close(fig)


def label(ax, x, y, text, dy=0.0, va="bottom"):
    ax.text(x, y + dy, text, ha="center", va=va, fontsize=6.2, color=INK)


# --------------------------------------------------------------------------------------
# Fig. 5 - kelvin margins over Farneback per seed, both sensors (95% block bootstrap)
# --------------------------------------------------------------------------------------
def fig_margins() -> None:
    seeds = ["7", "1337", "2024"]
    # GOES-19 mesoscale H1' (356 test triplets, 10 weeks)
    g_mae = [(0.079, 0.049, 0.107), (0.075, 0.044, 0.104), (0.076, 0.046, 0.105)]
    g_rmse = [(0.122, 0.081, 0.164), (0.117, 0.076, 0.159), (0.122, 0.081, 0.163)]
    # INSAT-3DR H1-INSAT (378-403 test triplets, 10 days)
    i_mae = [(0.107, 0.078, 0.135), (0.123, 0.096, 0.154), (0.112, 0.083, 0.142)]
    i_rmse = [(0.201, 0.170, 0.233), (0.216, 0.183, 0.253), (0.211, 0.169, 0.253)]

    fig, axes = plt.subplots(1, 2, figsize=(COL_W, 1.85), sharey=False)
    x = np.arange(3)
    w = 0.36
    for ax, g, i, title in (
        (axes[0], g_mae, i_mae, "(a) MAE margin"),
        (axes[1], g_rmse, i_rmse, "(b) RMSE margin"),
    ):
        for off, data, color, hatch, name in (
            (-w / 2 - 0.01, g, BLUE, None, "GOES-19 mesoscale"),
            (w / 2 + 0.01, i, ORANGE, "////", "INSAT-3DR"),
        ):
            vals = np.array([d[0] for d in data])
            lo = vals - np.array([d[1] for d in data])
            hi = np.array([d[2] for d in data]) - vals
            ax.bar(
                x + off,
                vals,
                w,
                color=color,
                edgecolor="white",
                linewidth=0.8,
                hatch=hatch,
                label=name,
                zorder=2,
            )
            ax.errorbar(
                x + off,
                vals,
                yerr=[lo, hi],
                fmt="none",
                ecolor=INK,
                elinewidth=0.7,
                capsize=1.8,
                zorder=3,
            )
        ax.axhline(0, color=INK2, linewidth=0.6)
        ax.set_xticks(x, seeds)
        ax.set_xlabel("Training seed")
        ax.set_title(title, loc="left", color=INK)
        ax.set_ylim(0, max(d[2] for d in i) * 1.12)
    axes[0].set_ylabel("Model better than Farnebäck (K)")
    handles, labels = axes[0].get_legend_handles_labels()
    fig.legend(
        handles, labels, loc="upper center", ncol=2, frameon=False, bbox_to_anchor=(0.55, 1.08)
    )
    fig.tight_layout(w_pad=1.0)
    save(fig, "fig5_margins")


# --------------------------------------------------------------------------------------
# Fig. 8 - margin by scene category on the INSAT v4 test split (seed 1337, single seed)
# --------------------------------------------------------------------------------------
def fig_categories() -> None:
    cats = ["Conv.\n614", "Cyclone\n1,148", "Strat.\n50", "Clear\n9"]
    psnr = [0.332, 0.105, 0.293, 0.328]
    mae_model = [2.636, 1.586, 1.758, 1.729]
    mae_farn = [2.732, 1.536, 1.811, 1.787]
    mae_margin = [f - m for f, m in zip(mae_farn, mae_model)]

    fig, axes = plt.subplots(1, 2, figsize=(COL_W, 1.9))
    x = np.arange(4)
    ax = axes[0]
    ax.bar(x, psnr, 0.6, color=BLUE, edgecolor="white", linewidth=0.8, zorder=2)
    for xi, v in zip(x, psnr):
        label(ax, xi, v, f"+{v:.3f}", dy=0.006)
    ax.set_title("(a) PSNR margin (dB)", loc="left", color=INK)
    ax.set_ylim(0, 0.4)

    ax = axes[1]
    colors = [BLUE if v >= 0 else ORANGE for v in mae_margin]
    hatches = [None if v >= 0 else "////" for v in mae_margin]
    for xi, v, c, h in zip(x, mae_margin, colors, hatches):
        ax.bar(xi, v, 0.6, color=c, edgecolor="white", linewidth=0.8, hatch=h, zorder=2)
        label(
            ax, xi, v, f"{v:+.3f}", dy=0.004 if v >= 0 else -0.004, va="bottom" if v >= 0 else "top"
        )
    ax.axhline(0, color=INK2, linewidth=0.6)
    ax.set_title("(b) MAE margin (K)", loc="left", color=INK)
    ax.set_ylim(-0.085, 0.125)
    for a in axes:
        a.set_xticks(x, cats, fontsize=6.2)
    fig.tight_layout(w_pad=0.8)
    save(fig, "fig8_categories")


# --------------------------------------------------------------------------------------
# Fig. 9 - IFNet ablation: parameters vs share of margin lost (non-inferiority at 25%)
# --------------------------------------------------------------------------------------
def fig_ablation() -> None:
    arms = [
        ("Control", 1_126_544, 0.0),
        ("Scales [4,2,1]→[2,1]", 804_555, 2.6),
        ("Depth 4→2 blocks", 682_640, 5.7),
        ("Width 64→32 ch.", 408_560, 7.8),
    ]
    fig, ax = plt.subplots(figsize=(COL_W, 1.75))
    ax.axhspan(25, 30, color="#f3f3f3", zorder=0)
    ax.axhline(25, color=INK2, linestyle=(0, (4, 2)), linewidth=0.8, zorder=1)
    ax.text(
        1.2e6,
        25.6,
        "non-inferiority tolerance (25 % of margin)",
        ha="right",
        va="bottom",
        fontsize=6.2,
        color=INK2,
    )
    xs = [a[1] for a in arms]
    ys = [a[2] for a in arms]
    ax.plot(xs, ys, color=GRID, linewidth=1.0, zorder=1)
    ax.scatter(xs[0], ys[0], s=34, color=INK, zorder=3, edgecolor="white", linewidth=1)
    ax.scatter(xs[1:], ys[1:], s=34, color=BLUE, zorder=3, edgecolor="white", linewidth=1)
    offsets = {
        0: (0, 6, "center", "bottom"),
        1: (0, -6, "center", "top"),
        2: (0, 6, "center", "bottom"),
        3: (0, 6, "center", "bottom"),
    }
    for k, (name, p, c) in enumerate(arms):
        dx, dy, ha, va = offsets[k]
        pct = "" if k == 0 else f" (−{100 * (1 - p / arms[0][1]):.0f} % params)"
        ax.annotate(
            f"{name}\n{c:.1f} %{pct}",
            (p, c),
            xytext=(dx, dy),
            textcoords="offset points",
            ha=ha,
            va=va,
            fontsize=5.8,
            color=INK,
        )
    ax.set_xlim(2.6e5, 1.24e6)
    ax.set_ylim(-9, 30)
    ax.set_xlabel("Trainable parameters")
    ax.set_ylabel("Margin given up (%)")
    ax.xaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v / 1e6:.1f} M"))
    fig.tight_layout()
    save(fig, "fig9_ablation")


# --------------------------------------------------------------------------------------
# Fig. 10 - classical baselines on the 356 confirmatory GOES-19 test triplets
# --------------------------------------------------------------------------------------
def fig_baselines() -> None:
    names = ["Farnebäck", "Linear blend", "TV-L1 (defaults)"]
    mae = [0.9486, 1.5748, 1.8699]
    psnr = [39.851, 35.978, 33.990]
    fig, axes = plt.subplots(1, 2, figsize=(COL_W, 1.25))
    y = np.arange(3)[::-1]
    for ax, vals, title, fmt, lim in (
        (axes[0], mae, "(a) MAE (K), lower is better", "{:.3f}", 2.25),
        (axes[1], psnr, "(b) PSNR (dB), higher is better", "{:.2f}", 46),
    ):
        ax.barh(y, vals, 0.58, color=[BLUE, "#9bbfe9", "#c7dbf3"], edgecolor="white", zorder=2)
        for yi, v in zip(y, vals):
            ax.text(v + lim * 0.015, yi, fmt.format(v), va="center", fontsize=6.2, color=INK)
        ax.set_xlim(0, lim)
        ax.set_title(title, loc="left", color=INK)
        ax.grid(axis="x")
        ax.grid(axis="y", visible=False)
    axes[0].set_yticks(y, names)
    axes[1].set_yticks(y, [])
    fig.tight_layout(w_pad=0.6)
    save(fig, "fig10_baselines")


# --------------------------------------------------------------------------------------
# Fig. 7 - Cyclone Fani case study: per-frame MAE, model vs Farneback (real holdout run)
# --------------------------------------------------------------------------------------
def fig_fani_series() -> None:
    v = json.loads((ROOT / "runs/insat-cyclone-fani/validation.json").read_text())
    t = [f["truth_timestamp"][11:16] for f in v["frames"]]
    m = np.array([f["model"]["mae"] for f in v["frames"]])
    fb = np.array([f["farneback"]["mae"] for f in v["frames"]])
    fig, axes = plt.subplots(
        2, 1, figsize=(COL_W, 2.35), sharex=True, gridspec_kw={"height_ratios": [1.6, 1]}
    )
    x = np.arange(len(t))
    ax = axes[0]
    ax.plot(
        x,
        fb,
        color=ORANGE,
        linewidth=1.6,
        marker="s",
        markersize=3.6,
        markeredgecolor="white",
        markeredgewidth=0.6,
        label="Farnebäck",
    )
    ax.plot(
        x,
        m,
        color=BLUE,
        linewidth=1.6,
        marker="o",
        markersize=3.8,
        markeredgecolor="white",
        markeredgewidth=0.6,
        label="SatTSR (model)",
    )
    ax.set_ylabel("MAE (K)")
    ax.set_ylim(0, 11)
    ax.legend(loc="lower left", frameon=False, ncol=2)
    ax.annotate(
        "largest error\nfor both methods",
        (5, m[5]),
        xytext=(6.3, 8.6),
        fontsize=6.0,
        color=INK2,
        ha="left",
        va="center",
        arrowprops={"arrowstyle": "-", "color": INK2, "linewidth": 0.5},
    )
    ax = axes[1]
    margin = fb - m
    for xi, d in zip(x, margin):
        ax.bar(
            xi,
            d,
            0.6,
            color=BLUE if d >= 0 else ORANGE,
            hatch=None if d >= 0 else "////",
            edgecolor="white",
            linewidth=0.8,
            zorder=2,
        )
    ax.axhline(0, color=INK2, linewidth=0.6)
    ax.set_ylabel("Margin (K)")
    ax.set_ylim(-0.13, 0.23)
    ax.set_xticks(x, t, rotation=0, fontsize=6.2)
    ax.set_xlabel("Held-out INSAT-3DR frame, 2 May 2019 (UTC)")
    fig.tight_layout(h_pad=0.4)
    fig.align_ylabels(axes)
    save(fig, "fig7_fani_series")


# --------------------------------------------------------------------------------------
# Fig. 6 - Cyclone Fani qualitative panel (real INSAT-3DR data, held-out frame 01:45 UTC)
# --------------------------------------------------------------------------------------
def fig_fani_panel() -> None:
    import xarray as xr

    out = xr.open_dataset(ROOT / "runs/insat-cyclone-fani/output.nc")
    val = xr.open_dataset(ROOT / "runs/insat-cyclone-fani/validation.nc")
    k = 3  # 01:45 UTC, bracketed by real frames at 01:15 (k-1) and 02:15 (k+1)
    i0 = out.brightness_temperature[k - 1].values
    i2 = out.brightness_temperature[k + 1].values
    pred = out.brightness_temperature[k].values
    truth = val.truth[k].values
    farn = val.farneback[k].values
    assert int(out.synthetic[k]) == 1 and int(val.has_truth[k]) == 1
    lat, lon = out.lat.values, out.lon.values
    extent = [lon.min(), lon.max(), lat.min(), lat.max()]
    gain = np.abs(farn - truth) - np.abs(pred - truth)  # >0: model closer to truth

    panels = [
        (i0, "(a) Observed $I_0$, 01:15 UTC (input)"),
        (truth, "(b) Held-out truth $I_1$, 01:45 UTC"),
        (i2, "(c) Observed $I_2$, 02:15 UTC (input)"),
        (farn, "(d) Farnebäck, 01:45 UTC"),
        (pred, "(e) SatTSR (synthetic), 01:45 UTC"),
        (gain, "(f) $|e_{\\mathrm{Farneb\\ddot{a}ck}}|-|e_{\\mathrm{SatTSR}}|$ (K)"),
    ]
    fig, axes = plt.subplots(2, 3, figsize=(FULL_W, 2.95))
    for ax, (img, title) in zip(axes.flat, panels):
        if img is gain:
            im_g = ax.imshow(
                np.clip(img, -6, 6),
                cmap="RdBu",
                vmin=-6,
                vmax=6,
                extent=extent,
                interpolation="nearest",
            )
        else:
            im_bt = ax.imshow(
                img, cmap="gray_r", vmin=190, vmax=305, extent=extent, interpolation="nearest"
            )
        ax.set_title(title, loc="left", fontsize=6.8, color=INK, pad=2)
        ax.grid(False)
        ax.set_xticks([75, 85, 95], ["75°E", "85°E", "95°E"], fontsize=5.6)
        ax.set_yticks([10, 15, 20], ["10°N", "15°N", "20°N"], fontsize=5.6)
        ax.tick_params(length=2, pad=1)
        for s in ax.spines.values():
            s.set_visible(True)
            s.set_linewidth(0.4)
    fig.subplots_adjust(left=0.05, right=0.93, top=0.94, bottom=0.07, wspace=0.12, hspace=0.32)
    cax1 = fig.add_axes([0.945, 0.55, 0.009, 0.36])
    cb1 = fig.colorbar(im_bt, cax=cax1)
    cb1.set_label("Brightness temp. (K)", fontsize=6)
    cb1.ax.tick_params(labelsize=5.6, length=2)
    cax2 = fig.add_axes([0.945, 0.08, 0.009, 0.36])
    cb2 = fig.colorbar(im_g, cax=cax2)
    cb2.set_label("blue: model closer (K)", fontsize=6)
    cb2.ax.tick_params(labelsize=5.6, length=2)
    fig.savefig(OUT / "fig6_fani_panel.png", dpi=300, bbox_inches="tight", pad_inches=0.02)
    plt.close(fig)
    f = json.loads((ROOT / "runs/insat-cyclone-fani/validation.json").read_text())["frames"][1]
    print(
        "fani 01:45  model MAE %.3f  farneback MAE %.3f  model-closer pixels %.1f%%"
        % (f["model"]["mae"], f["farneback"]["mae"], 100 * np.nanmean(gain > 0))
    )


# --------------------------------------------------------------------------------------
# Reliability diagram - predicted sigma vs observed RMS error (docs/calibration-result.md)
# 60 held-out validation triplets, 59,062,500 pixels, floor -14 (after the fix)
# --------------------------------------------------------------------------------------
def fig_reliability() -> None:
    pred = [0.156, 0.336, 0.535, 0.732, 0.922, 1.135, 1.413, 1.815, 2.905]
    obs = [0.130, 0.356, 0.596, 0.806, 1.010, 1.234, 1.535, 2.005, 3.455]
    fig, ax = plt.subplots(figsize=(COL_W, 2.05))
    lim = 3.7
    ax.plot([0, lim], [0, lim], color=INK2, linestyle=(0, (4, 2)), linewidth=0.8, zorder=1)
    ax.text(3.62, 3.3, "perfect\ncalibration", fontsize=6.2, color=INK2, ha="right", va="top")
    ax.plot(pred, obs, color=BLUE, linewidth=1.6, zorder=2)
    ax.scatter(pred, obs, s=22, color=BLUE, edgecolor="white", linewidth=0.8, zorder=3)
    ax.text(
        0.12,
        2.55,
        "variance head, floor −14\n(9 of 10 bins populated)",
        fontsize=6.2,
        color=INK,
        ha="left",
        va="center",
    )
    # Saturated head before the fix: predicted sigma pinned at 1.666 K (2 populated bins)
    ax.axvline(1.666, color=ORANGE, linewidth=1.2, linestyle=(0, (1, 1.5)), zorder=1)
    ax.text(
        1.70,
        0.25,
        "old floor −9: σ pinned at 1.67 K\n(82 % of pixels, 2 bins)",
        fontsize=6.0,
        color=INK,
        ha="left",
        va="bottom",
    )
    ax.annotate(
        "top bin under-claims:\n2.91 K claimed, 3.46 K observed",
        (2.905, 3.455),
        xytext=(3.62, 1.35),
        fontsize=6.0,
        color=INK,
        ha="right",
        va="center",
        arrowprops={"arrowstyle": "-", "color": INK2, "linewidth": 0.5},
    )
    ax.set_xlim(0, lim)
    ax.set_ylim(0, lim)
    ax.set_aspect("auto")
    ax.set_xlabel("Predicted σ (K)")
    ax.set_ylabel("Observed RMS error (K)")
    ax.grid(axis="both")
    fig.tight_layout()
    save(fig, "fig_reliability")


# --------------------------------------------------------------------------------------
# Fig. 8 (rerun) - multi-seed reliability from reports/calibration/cal_s{seed}.json
# 160 test triplets per seed, all-pixels stratum
# --------------------------------------------------------------------------------------
def fig_reliability_rerun() -> None:
    import json as _json
    import pathlib as _pathlib

    repo = _pathlib.Path(__file__).resolve().parents[2]
    seeds = [("s7", BLUE, None), ("s2024", ORANGE, "--"), ("s1337", INK2, ":")]
    labels = {
        "s7": "Seed 7 (z=0.989, pass)",
        "s2024": "Seed 2024 (z=0.957, pass)",
        "s1337": "Seed 1337 (z=0.891, fail)",
    }
    fig, ax = plt.subplots(figsize=(COL_W, 2.05))
    lim = 3.7
    ax.plot([0, lim], [0, lim], color=INK2, linestyle=(0, (4, 2)), linewidth=0.8, zorder=1)
    ax.text(3.62, 3.3, "perfect\ncalibration", fontsize=6.2, color=INK2, ha="right", va="top")
    for seed, color, ls in seeds:
        path = repo / f"reports/calibration/cal_{seed}.json"
        with open(path) as fh:
            d = _json.load(fh)
        bins = d["all"]["bins"]
        pred = [b["predicted"] for b in bins]
        obs = [b["observed"] for b in bins]
        kw = {"linewidth": 1.4, "zorder": 2, "label": labels[seed], "color": color}
        if ls:
            kw["linestyle"] = ls
        ax.plot(pred, obs, **kw)
        ax.scatter(pred, obs, s=16, color=color, edgecolor="white", linewidth=0.6, zorder=3)
    ax.set_xlim(0, lim)
    ax.set_ylim(0, lim)
    ax.set_aspect("auto")
    ax.set_xlabel("Predicted σ (K)")
    ax.set_ylabel("Observed RMS error (K)")
    ax.legend(fontsize=6.0, frameon=False)
    ax.grid(axis="both")
    fig.tight_layout()
    save(fig, "fig_reliability_rerun")


if __name__ == "__main__":
    fig_reliability()
    fig_reliability_rerun()
    fig_margins()
    fig_categories()
    fig_ablation()
    fig_baselines()
    fig_fani_series()
    fig_fani_panel()
    print("figures written to", OUT)
