"""PNG frame export and time-lapse animation."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from sattsr.io.writer import read_frames_nc
from sattsr.viz.colormap import bt_to_rgb


def save_png(bt: np.ndarray, path: str | Path, *, vmin: float = 180.0, vmax: float = 310.0) -> Path:
    """Write one brightness-temperature array as a colour PNG."""
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(bt_to_rgb(bt, vmin=vmin, vmax=vmax), mode="RGB").save(out)
    return out


def render_run_frames(
    run_dir: str | Path, *, vmin: float = 180.0, vmax: float = 310.0
) -> list[Path]:
    """Render every frame in a run's `output.nc` to `frames/NNN.png`."""
    root = Path(run_dir)
    nc_path = root / "output.nc"
    if not nc_path.exists():
        raise FileNotFoundError(f"no output.nc in {root}")

    frames, _ = read_frames_nc(nc_path)
    frames_dir = root / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    return [
        save_png(frame.bt, frames_dir / f"{i:03d}.png", vmin=vmin, vmax=vmax)
        for i, frame in enumerate(frames)
    ]


@dataclass(frozen=True)
class FrameLabel:
    """What an animation frame must say about itself: run, time and provenance."""

    run_id: str
    timestamp: str  # ISO-8601, UTC
    synthetic: bool


def stamp_lines(label: FrameLabel) -> tuple[str, str]:
    """(header line, provenance line) printed on an animation frame."""
    time = label.timestamp.replace("T", " ")
    for suffix in ("+00:00", "Z"):
        if time.endswith(suffix):
            time = time[: -len(suffix)]
    provenance = "SYNTHETIC - MODEL GENERATED" if label.synthetic else "OBSERVED"
    return f"SatTSR | {label.run_id} | {time}Z", provenance


_SYNTHETIC_RGB = (85, 198, 218)
_OBSERVED_RGB = (232, 237, 244)


def stamp_image(image: Image.Image, label: FrameLabel) -> Image.Image:
    """Return an RGB COPY of `image` with the provenance stamp composited on.

    The source frame is never modified: only this export copy carries the stamp, so
    the scientific pixels on disk stay exactly as the model produced them.
    """
    out = image.convert("RGB")
    width, height = out.size
    size = max(12, round(height / 38))
    pad = round(size * 0.6)
    bar_h = size * 2 + pad * 3
    top, provenance = stamp_lines(label)

    overlay = Image.new("RGBA", out.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.rectangle([0, height - bar_h, width, height], fill=(5, 8, 15, 215))
    out = Image.alpha_composite(out.convert("RGBA"), overlay).convert("RGB")

    draw = ImageDraw.Draw(out)
    font = ImageFont.load_default(size=size)
    colour = _SYNTHETIC_RGB if label.synthetic else _OBSERVED_RGB
    if label.synthetic:  # dashed rule: never colour alone
        y = height - bar_h + 1
        for x in range(0, width, 20):
            draw.line([(x, y), (min(x + 12, width), y)], fill=_SYNTHETIC_RGB, width=3)
    draw.text((pad, height - bar_h + pad), top, font=font, fill=_OBSERVED_RGB)
    draw.text((pad, height - bar_h + pad * 2 + size), provenance, font=font, fill=colour)
    return out


def make_animation(
    png_paths: Sequence[str | Path],
    out_path: str | Path,
    *,
    fps: int = 6,
    labels: Sequence[FrameLabel] | None = None,
) -> Path:
    """Combine PNGs into a looping animated GIF.

    With `labels` (one per frame) every frame carries its own provenance stamp.
    """
    paths = [Path(p) for p in png_paths]
    if not paths:
        raise ValueError("cannot build an animation from zero frames")
    if labels is not None and len(labels) != len(paths):
        raise ValueError("labels must match the frames one to one")

    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    images = []
    for i, p in enumerate(paths):
        with Image.open(p) as src:
            frame = stamp_image(src, labels[i]) if labels is not None else src.convert("RGB")
        images.append(frame.convert("P", palette=Image.ADAPTIVE))
    try:
        images[0].save(
            out,
            save_all=True,
            append_images=images[1:],
            duration=max(int(1000 / max(fps, 1)), 20),
            loop=0,
            optimize=False,
        )
    finally:
        for image in images:
            image.close()
    return out


def render_run_animations(run_dir: str | Path, *, fps: int = 6) -> dict[str, Path]:
    """Build the two animations the dashboard compares side by side.

    `original` contains only observed frames, at the sensor's native cadence.
    `interpolated` contains every frame, observed and synthesized.
    """
    root = Path(run_dir)
    frames, flags = read_frames_nc(root / "output.nc")
    frames_dir = root / "frames"
    if not frames_dir.exists():
        render_run_frames(root)
    labels = [
        FrameLabel(root.name, f.timestamp.isoformat(), bool(s))
        for f, s in zip(frames, flags, strict=True)
    ]

    all_pngs = [frames_dir / f"{i:03d}.png" for i in range(len(frames))]
    observed = [p for p, synthetic in zip(all_pngs, flags, strict=True) if not synthetic]
    observed_labels = [lab for lab in labels if not lab.synthetic]

    animations_dir = root / "animations"
    return {
        "original": make_animation(
            observed, animations_dir / "original.gif", fps=fps, labels=observed_labels
        ),
        "interpolated": make_animation(
            all_pngs, animations_dir / "interpolated.gif", fps=fps, labels=labels
        ),
    }
