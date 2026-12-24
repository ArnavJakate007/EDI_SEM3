"""Shared colours and Matplotlib settings for the README figures."""

from __future__ import annotations

import argparse
from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "docs" / "assets"
RESULTS = ROOT / "docs" / "results"

BACKGROUND = "#101D2B"
PANEL = "#183D52"
TEXT = "#E7EDF2"
MUTED = "#8FA5B5"
GRID = "#2A4A60"
# Brand accents, used for headings and diagram strokes.
TEAL = "#43C4C1"
ORANGE = "#F0A65B"
# Darker steps of the same hues for chart marks: validated on BACKGROUND with
# the dataviz palette checks (lightness band, chroma, colour-vision separation).
SATTSR = "#1FA5A2"
FARNEBACK = "#D98632"
LINEAR = MUTED  # context series: always also labelled in text
TVL1 = "#5F7688"  # context series: always also labelled in text


def apply_style() -> None:
    plt.rcParams.update(
        {
            "figure.facecolor": BACKGROUND,
            "axes.facecolor": BACKGROUND,
            "savefig.facecolor": BACKGROUND,
            "text.color": TEXT,
            "axes.labelcolor": TEXT,
            "axes.edgecolor": GRID,
            "xtick.color": MUTED,
            "ytick.color": MUTED,
            "xtick.labelcolor": TEXT,
            "ytick.labelcolor": MUTED,
            "axes.grid": True,
            "grid.color": GRID,
            "grid.linewidth": 0.6,
            "axes.axisbelow": True,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "font.size": 11,
            "axes.titlesize": 12,
            "axes.titleweight": "bold",
            "legend.frameon": False,
        }
    )


def save(fig: plt.Figure, relative: str, *, dpi: int = 160) -> Path:
    path = ASSETS / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(path, dpi=dpi, metadata={"Software": None})
    plt.close(fig)
    print(f"wrote {path.relative_to(ROOT).as_posix()}")
    return path


if __name__ == "__main__":
    argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    ).parse_args()
