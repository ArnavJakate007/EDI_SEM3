"""Write the README diagrams and badge strip as self-contained SVG files.

The content follows the code: src/sattsr/models/ (model), src/sattsr/infer/,
src/sattsr/eval/ and web/app.py (system). The parameter counts are those of the
classical-flow configuration used by the headline experiments.

    python scripts/make_diagrams.py
"""

from __future__ import annotations

import argparse
from pathlib import Path
from xml.sax.saxutils import escape

ASSETS = Path(__file__).resolve().parents[1] / "docs" / "assets"
BG, PANEL, TEAL, ORANGE = "#101D2B", "#183D52", "#43C4C1", "#F0A65B"
TEXT, MUTED, LINE = "#E7EDF2", "#8FA5B5", "#3A5A72"
WIDTH = 720


class Svg:
    def __init__(self, height: int, title: str, description: str) -> None:
        self.height = height
        self.parts = [
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {height}" '
            f'width="{WIDTH}" height="{height}" role="img" '
            'font-family="system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">',
            f"<title>{escape(title)}</title>",
            f"<desc>{escape(description)}</desc>",
            "<defs>"
            + "".join(
                f'<marker id="a{name}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" '
                f'markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" '
                f'fill="{colour}"/></marker>'
                for name, colour in (("m", MUTED), ("t", TEAL), ("o", ORANGE))
            )
            + "</defs>",
            f'<rect width="{WIDTH}" height="{height}" rx="10" fill="{BG}"/>',
        ]

    def rect(self, x, y, w, h, *, fill=PANEL, stroke=LINE, dashed=False, width=1.5) -> None:
        dash = ' stroke-dasharray="7 5"' if dashed else ""
        self.parts.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="{fill}" '
            f'stroke="{stroke}" stroke-width="{width}"{dash}/>'
        )

    def text(self, x, y, value, *, size=17, colour=TEXT, anchor="middle", bold=False) -> None:
        weight = ' font-weight="700"' if bold else ""
        self.parts.append(
            f'<text x="{x}" y="{y}" font-size="{size}" fill="{colour}" '
            f'text-anchor="{anchor}"{weight}>{escape(value)}</text>'
        )

    def node(self, x, y, w, h, title, *lines, stroke=LINE, dashed=False, title_colour=TEXT):
        self.rect(x, y, w, h, stroke=stroke, dashed=dashed)
        middle = x + w / 2
        top = y + h / 2 - (len(lines) * 21) / 2 + 6
        self.text(middle, top, title, size=18, bold=True, colour=title_colour)
        for index, line in enumerate(lines, 1):
            self.text(middle, top + index * 22, line, size=15, colour=MUTED)

    def arrow(self, *points, colour=MUTED, dashed=False) -> None:
        marker = {MUTED: "m", TEAL: "t", ORANGE: "o"}[colour]
        dash = ' stroke-dasharray="7 5"' if dashed else ""
        path = "M" + " L".join(f"{x} {y}" for x, y in points)
        self.parts.append(
            f'<path d="{path}" fill="none" stroke="{colour}" stroke-width="2"{dash} '
            f'marker-end="url(#a{marker})"/>'
        )

    def circle(self, x, y, r, *, fill, opacity=1.0) -> None:
        self.parts.append(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{fill}" opacity="{opacity}"/>')

    def save(self, name: str) -> None:
        path = ASSETS / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("\n".join([*self.parts, "</svg>"]) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {name}")


def observation_gap() -> None:
    svg = Svg(
        470,
        "Conceptual timeline of the temporal observation gap",
        "A satellite observes a scene at two times. Nothing is observed in between. SatTSR "
        "synthesises the middle frame from the two observations and flags it as synthetic.",
    )

    def frame(x, y, cloud_x, *, stroke, dashed=False, fill=PANEL):
        svg.rect(x, y, 150, 110, stroke=stroke, dashed=dashed, fill=fill, width=2.5)
        svg.circle(x + cloud_x, y + 58, 24, fill=TEXT, opacity=0.85)
        svg.circle(x + cloud_x + 22, y + 66, 17, fill=TEXT, opacity=0.65)

    svg.text(
        24, 34, "Conceptual schematic, not satellite data", size=15, colour=ORANGE, anchor="start"
    )
    svg.text(24, 68, "What the satellite gives", size=20, bold=True, anchor="start")
    frame(40, 86, 40, stroke=MUTED)
    frame(530, 86, 85, stroke=MUTED)
    svg.rect(285, 86, 150, 110, fill=BG, stroke=ORANGE, dashed=True, width=2)
    svg.text(360, 136, "not", size=18, colour=ORANGE, bold=True)
    svg.text(360, 160, "observed", size=18, colour=ORANGE, bold=True)
    svg.arrow((198, 141), (277, 141), dashed=True)
    svg.arrow((443, 141), (522, 141), dashed=True)
    for x, label in ((115, "scan at t − Δ"), (360, "t"), (605, "scan at t + Δ")):
        svg.text(x, 222, label, size=16, colour=MUTED)

    svg.text(24, 270, "What SatTSR adds", size=20, bold=True, anchor="start")
    frame(40, 288, 40, stroke=MUTED)
    frame(285, 288, 62, stroke=TEAL, fill="#123B45")
    frame(530, 288, 85, stroke=MUTED)
    svg.arrow((198, 343), (277, 343), colour=TEAL)
    svg.arrow((522, 343), (443, 343), colour=TEAL)
    svg.text(115, 424, "observed", size=16)
    svg.text(360, 424, "synthesised, synthetic=1", size=16, colour=TEAL, bold=True)
    svg.text(605, 424, "observed", size=16)
    svg.text(
        360,
        452,
        "Δ in this project: 1 or 10 minutes (GOES-19), 30 minutes (INSAT-3DR)",
        size=15,
        colour=MUTED,
    )
    svg.save("problem-observation-gap.svg")


def system_architecture() -> None:
    svg = Svg(
        640,
        "SatTSR system architecture",
        "Sensor readers build a brightness-temperature cache. Training and evaluation read the "
        "cache. Inference writes NetCDF products flagged as synthetic, which the FastAPI "
        "dashboard serves. One model is trained per sensor domain.",
    )
    for x, name, sub in (
        (24, "GOES-19", "ABI Band 13"),
        (260, "Himawari-8", "AHI Band 13"),
        (496, "INSAT-3DR", "TIR1"),
    ):
        svg.node(x, 24, 200, 64, name, sub)
        svg.arrow((x + 100, 88), (x + 100, 108), (360, 108), (360, 128))
    svg.node(160, 130, 400, 78, "Ingest and regrid", "src/sattsr/io · geo · data")
    svg.arrow((360, 208), (360, 232))
    svg.node(160, 234, 400, 78, "Frame cache", "brightness temperature in kelvin")
    svg.arrow((250, 312), (250, 334), (180, 334), (180, 356))
    svg.arrow((470, 312), (470, 334), (540, 334), (540, 356), colour=TEAL)

    svg.node(
        24,
        358,
        312,
        110,
        "Training",
        "frame triplets, frozen splits",
        "one model per sensor domain",
        "src/sattsr/train · losses",
    )
    svg.node(
        384,
        358,
        312,
        110,
        "Inference",
        "fill, tile, flow, model",
        "reassemble",
        "src/sattsr/infer",
        stroke=TEAL,
    )
    svg.arrow((336, 413), (382, 413))
    svg.text(359, 396, "ckpt", size=14, colour=MUTED)

    svg.arrow((180, 468), (180, 520))
    svg.arrow((540, 468), (540, 520), colour=TEAL)
    svg.node(24, 522, 312, 94, "Evaluation", "cache + checkpoint", "vs linear, Farneback, TV-L1")
    svg.node(
        384,
        522,
        312,
        94,
        "NetCDF + manifest",
        "synthetic=1 on every made frame",
        "served by FastAPI → React",
        stroke=TEAL,
    )
    svg.save("system-architecture.svg")


def model_architecture() -> None:
    svg = Svg(
        1010,
        "SatTSR model architecture",
        "Two input frames go to a flow estimator (Farneback, or the rejected RAFT-lite "
        "variant). The flow is scaled to the target time and refined by three IFBlocks. The two "
        "warped frames are blended by a mask, and a small U-Net adds a bounded residual. An "
        "optional head predicts per-pixel variance.",
    )
    svg.node(60, 20, 190, 68, "Frame I₀", "1 × H × W, scaled 0–1")
    svg.node(470, 20, 190, 68, "Frame I₂", "1 × H × W, scaled 0–1")
    svg.arrow((155, 88), (155, 126))
    svg.arrow((565, 88), (565, 108), (330, 108), (330, 126))
    svg.node(
        40,
        128,
        370,
        84,
        "Farneback optical flow",
        "both directions, no learned weights",
        "used by the headline results",
        stroke=TEAL,
    )
    svg.node(
        440,
        128,
        250,
        84,
        "RAFT-lite (variant)",
        "430,730 parameters",
        "did worse (H2)",
        dashed=True,
        stroke=ORANGE,
    )
    svg.arrow((225, 212), (225, 246), colour=TEAL)
    svg.arrow((565, 212), (565, 230), (320, 230), (320, 246), colour=ORANGE, dashed=True)
    svg.node(
        120,
        248,
        480,
        76,
        "Scale the flow to time t",
        "F(t→0) = −t · F(0→2)     F(t→2) = −(1−t) · F(2→0)",
    )
    svg.arrow((360, 324), (360, 356), colour=TEAL)

    svg.rect(40, 358, 640, 190, fill=BG, stroke=TEAL)
    svg.text(
        360, 386, "IFNet, coarse to fine · 965,967 parameters", size=18, bold=True, colour=TEAL
    )
    for x, label, scale in (
        (62, "IFBlock 1", "scale 1/4"),
        (272, "IFBlock 2", "scale 1/2"),
        (482, "IFBlock 3", "full scale"),
    ):
        svg.node(x, 404, 176, 72, label, scale)
    svg.arrow((238, 440), (270, 440), colour=TEAL)
    svg.arrow((448, 440), (480, 440), colour=TEAL)
    svg.text(360, 506, "each block reads the warped pair, t, mask and flow,", size=15, colour=MUTED)
    svg.text(360, 528, "and adds a flow correction and a mask correction", size=15, colour=MUTED)

    svg.arrow((360, 548), (360, 576), colour=TEAL)
    svg.node(120, 578, 480, 78, "Warp and fuse", "merged = σ(m) · warp(I₀) + (1 − σ(m)) · warp(I₂)")
    svg.arrow((360, 656), (360, 692), colour=TEAL)
    svg.text(346, 678, "7 channels", size=14, colour=MUTED, anchor="end")
    svg.node(
        60,
        694,
        390,
        100,
        "RefineNet",
        "small U-Net, 2 levels · 160,577 parameters",
        "residual = 0.5 · tanh(·)",
        stroke=TEAL,
    )
    svg.node(
        486, 694, 200, 100, "Variance head", "optional · 8,193", "log σ² per pixel", dashed=True
    )
    svg.arrow((450, 672), (586, 672), (586, 692), dashed=True)
    svg.parts.append(
        f'<path d="M360 672 L450 672" stroke="{MUTED}" stroke-width="2" '
        'stroke-dasharray="7 5" fill="none"/>'
    )
    svg.arrow((255, 794), (255, 826), colour=TEAL)
    svg.node(
        100,
        828,
        310,
        78,
        "Synthesised frame Î",
        "clip(merged + residual, 0, 1)",
        stroke=TEAL,
        title_colour=TEAL,
    )
    svg.arrow((586, 794), (586, 826), dashed=True)
    svg.node(486, 828, 200, 78, "σ map", "variance checkpoints", dashed=True)
    svg.text(360, 946, "Classical-flow model: 1,126,544 parameters in total.", size=16)
    svg.text(
        360, 974, 'Note: the configuration default is flow_source="raft";', size=15, colour=MUTED
    )
    svg.text(360, 996, 'the headline experiments set it to "classical".', size=15, colour=MUTED)
    svg.save("model-architecture.svg")


def tech_badges() -> None:
    """A local badge strip, so the README depends on no external image host."""
    labels = (
        ("Python", "3.11+"),
        ("PyTorch", "model"),
        ("FastAPI", "service"),
        ("React", "dashboard"),
    )
    x, parts = 0, []
    for name, note in labels:
        left, right = 9 * len(name) + 14, 8 * len(note) + 14
        parts.append(
            f'<rect x="{x}" width="{left}" height="22" fill="{PANEL}"/>'
            f'<rect x="{x + left}" width="{right}" height="22" fill="{TEAL}"/>'
            f'<text x="{x + left / 2}" y="15" fill="{TEXT}">{name}</text>'
            f'<text x="{x + left + right / 2}" y="15" fill="{BG}">{note}</text>'
        )
        x += left + right + 8
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{x - 8}" height="22" role="img" '
        'font-family="Verdana, DejaVu Sans, sans-serif" font-size="12" text-anchor="middle">'
        "<title>Python 3.11+, PyTorch, FastAPI, React</title>" + "".join(parts) + "</svg>"
    )
    (ASSETS / "tech-badges.svg").write_text(svg + "\n", encoding="utf-8", newline="\n")
    print("wrote tech-badges.svg")


def main() -> None:
    argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    ).parse_args()
    observation_gap()
    system_architecture()
    model_architecture()
    tech_badges()


if __name__ == "__main__":
    main()
