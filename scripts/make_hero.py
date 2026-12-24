"""Compose the README hero from real GOES-19 data.

Left: the three frames of the held-out H1' median case (two observed, the middle one
synthesised by SatTSR and labelled so). Right: a GOES-19 ABI Band 13 full disk from
NOAA's public archive, scanned at the same minute, shown for context only; it is not
part of any experiment. Both use one false-colour scale. Nothing is generated art.

Needs the checkpoint and frame cache for the left side (not public). The full disk
(about 24 MB) is downloaded once to a temporary folder.

    python scripts/make_hero.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import tempfile
import urllib.request
from pathlib import Path

import matplotlib
import numpy as np
import torch
import xarray as xr
from figure_style import ASSETS, BACKGROUND, MUTED, TEAL, TEXT
from make_comparison_figures import load_model, reconstruct, select
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image, ImageDraw, ImageFont

FULL_DISK = (
    "https://noaa-goes19.s3.amazonaws.com/ABI-L2-CMIPF/2025/148/21/"
    "OR_ABI-L2-CMIPF-M6C13_G19_s20251482150212_e20251482159532_c20251482159586.nc"
)
FULL_DISK_SHA256 = "993b56f2ac3832aa3c11b1526fb0c12b5c096c1180432ef0929655df0aec1295"
COLD, WARM = 190.0, 310.0
STOPS = (
    (190, "#B4532A"),
    (206, "#F0A65B"),
    (220, "#F7E3C4"),
    (234, "#E7EDF2"),
    (250, "#9FD9D8"),
    (264, "#43C4C1"),
    (280, "#23707F"),
    (294, "#183D52"),
    (310, "#132B40"),
)
THERMAL = LinearSegmentedColormap.from_list(
    "thermal", [((k - COLD) / (WARM - COLD), c) for k, c in STOPS]
)
WIDTH, HEIGHT = 1600, 900


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    name = "DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf"
    return ImageFont.truetype(str(Path(matplotlib.get_data_path()) / "fonts" / "ttf" / name), size)


def colourise(kelvin: np.ndarray) -> Image.Image:
    """False colour; pixels without data take the background colour."""
    scaled = np.clip((kelvin - COLD) / (WARM - COLD), 0, 1)
    rgb = (THERMAL(np.nan_to_num(scaled, nan=1.0))[..., :3] * 255).astype(np.uint8)
    background = np.array([int(BACKGROUND[i : i + 2], 16) for i in (1, 3, 5)], dtype=np.uint8)
    rgb[~np.isfinite(kelvin)] = background
    return Image.fromarray(rgb, "RGB")


def full_disk() -> Image.Image:
    path = Path(tempfile.gettempdir()) / "sattsr_goes19_fulldisk_c13.nc"
    if not path.is_file():
        urllib.request.urlretrieve(FULL_DISK, path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != FULL_DISK_SHA256:
        raise SystemExit(f"STOPPED: {path} is not the expected full-disk file")
    with xr.open_dataset(path) as ds:
        kelvin = ds["CMI"].values[::4, ::4].astype(np.float32)
    return colourise(kelvin)


def main() -> None:
    argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    ).parse_args()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model, cfg, digest = load_model("clean_classical_s1337", device)
    case = select("h1prime__test_clean_classical_s1337")[0]
    result = reconstruct(case, "mesoscale", model, cfg, device)

    canvas = Image.new("RGB", (WIDTH, HEIGHT), BACKGROUND)
    canvas.paste(full_disk().resize((1000, 1000), Image.LANCZOS), (850, -50))
    draw = ImageDraw.Draw(canvas)

    draw.text((76, 70), "SatTSR", font=font(132, True), fill=TEXT)
    draw.text((82, 238), "Temporal super-resolution for", font=font(36), fill=TEXT)
    draw.text((82, 290), "geostationary thermal-infrared imagery", font=font(36), fill=TEXT)
    draw.text(
        (82, 366),
        "Synthesises the frame between two real satellite scans,",
        font=font(25),
        fill=MUTED,
    )
    draw.text((82, 400), "and marks it as synthetic.", font=font(25), fill=MUTED)

    times = result["times"]
    strip = (
        (result["i0"], "observed", times[0], False),
        (result["frames"]["model"], "SYNTHETIC", times[1], True),
        (result["i2"], "observed", times[2], False),
    )
    for index, (frame, label, stamp, synthetic) in enumerate(strip):
        x, y, size = 82 + index * 254, 500, 230
        canvas.paste(colourise(frame).resize((size, size), Image.LANCZOS), (x, y))
        draw.rectangle(
            (x - 3, y - 3, x + size + 2, y + size + 2),
            outline=TEAL if synthetic else "#3A5A72",
            width=4 if synthetic else 2,
        )
        draw.text((x, y + size + 14), label, font=font(21, True), fill=TEAL if synthetic else TEXT)
        draw.text((x, y + size + 42), f"{stamp:%H:%M:%S} UTC", font=font(19), fill=MUTED)

    draw.text(
        (82, 836),
        f"Real NOAA GOES-19 ABI Band 13, {times[1]:%Y-%m-%d}. False colour: bright = cold cloud.",
        font=font(18),
        fill=MUTED,
    )
    draw.text(
        (82, 862),
        "Frames: held-out test case (median error). Globe: full disk at 21:50 UTC, for context.",
        font=font(18),
        fill=MUTED,
    )

    path = ASSETS / "hero-sattsr.png"
    canvas.convert("P", palette=Image.ADAPTIVE, colors=256).save(path, optimize=True)
    path.with_suffix(".json").write_text(
        json.dumps(
            {
                "script": "scripts/make_hero.py",
                "full_disk_url": FULL_DISK,
                "full_disk_sha256": FULL_DISK_SHA256,
                "case": {
                    "target_time": case["timestamp"],
                    "rule": "H1' nearest-rank median of SatTSR per-sample MAE",
                    "k": case["k"],
                    "n": case["n"],
                    "model_mae_k": round(result["mae"]["model"], 6),
                },
                "checkpoint_sha256": digest,
                "colour_range_k": [COLD, WARM],
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
        newline="\n",
    )
    print(f"wrote {path.name}")


if __name__ == "__main__":
    main()
