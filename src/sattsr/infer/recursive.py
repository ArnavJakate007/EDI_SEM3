"""Full-grid tiled prediction and recursive temporal bisection."""

from __future__ import annotations

from collections.abc import Sequence

import numpy as np
import torch

from sattsr.config import NormalizationConfig
from sattsr.data.radiometry import denormalize_bt, fill_missing, normalize_bt
from sattsr.data.tiling import crop_to, extract_tile, pad_to_multiple, reassemble, tile_positions
from sattsr.io.base import Frame
from sattsr.models.flow import classical_flow_pair
from sattsr.models.interpolator import FrameInterpolator


@torch.no_grad()
def _predict(
    model: FrameInterpolator,
    i0: np.ndarray,
    i2: np.ndarray,
    *,
    device: torch.device,
    norm: NormalizationConfig,
    tile_size: int = 256,
    tile_overlap: int = 32,
    t: float = 0.5,
    batch_size: int = 8,
    want_variance: bool = False,
) -> tuple[np.ndarray, np.ndarray | None]:
    """Synthesize the frame at `t`, and its variance when the model predicts one.

    The variance is reassembled from the same tiles as the frame, so it describes
    exactly the pixels that were produced -- including inside a recursive
    bisection, where a direct prediction at `t` would describe a different frame.
    """
    a = np.asarray(i0, dtype=np.float32)
    b = np.asarray(i2, dtype=np.float32)
    if a.shape != b.shape:
        raise ValueError(f"shape mismatch: {a.shape} vs {b.shape}")

    multiple = max(model.size_multiple, 1)
    effective_tile = min(tile_size, min(a.shape))
    effective_tile = max((effective_tile // multiple) * multiple, multiple)
    # Cap the overlap at a quarter of the tile: `hann_weight` builds its taper from
    # both edges, and a wider band would make the two ramps collide.
    effective_overlap = max(min(tile_overlap, effective_tile // 4), 0)

    # Missing pixels are filled with each frame's own finite mean BEFORE padding and
    # tiling -- the rule the baselines apply -- so no missing region reaches the model
    # as normalize_bt's 180 K sentinel. New names on purpose: `both_invalid` below is
    # computed from the ORIGINAL frames, and filling in place would silently stop the
    # output being masked where neither input saw anything.
    a_in, b_in = fill_missing(a), fill_missing(b)
    a_pad, original = pad_to_multiple(a_in, multiple, min_size=effective_tile)
    b_pad, _ = pad_to_multiple(b_in, multiple, min_size=effective_tile)

    specs = tile_positions(a_pad.shape, effective_tile, effective_overlap)
    tiles_a = [normalize_bt(extract_tile(a_pad, s), norm) for s in specs]
    tiles_b = [normalize_bt(extract_tile(b_pad, s), norm) for s in specs]

    model.eval().to(device)
    predictions: list[np.ndarray] = []
    variances: list[np.ndarray] = []
    for start in range(0, len(specs), batch_size):
        chunk = slice(start, start + batch_size)
        x0 = torch.from_numpy(np.stack(tiles_a[chunk]))[:, None].to(device)
        x2 = torch.from_numpy(np.stack(tiles_b[chunk]))[:, None].to(device)
        tt = torch.full((x0.shape[0],), float(t), device=device, dtype=x0.dtype)
        # A model trained on classical flow has no flow network, so inference has to
        # estimate the flow the same way training did or the model runs blind.
        pair = None
        if getattr(model, "flow_source", "raft") == "classical":
            pair = torch.from_numpy(
                np.stack(
                    [
                        np.concatenate(classical_flow_pair(p0, p2), axis=0)
                        for p0, p2 in zip(tiles_a[chunk], tiles_b[chunk], strict=True)
                    ]
                )
            ).to(device=device, dtype=x0.dtype)
        out_tiles = model(x0, x2, tt, flow_pair=pair)
        predictions.extend(out_tiles["pred"].float().cpu().numpy()[:, 0])
        if want_variance and "log_var" in out_tiles:
            variances.extend(torch.exp(out_tiles["log_var"]).float().cpu().numpy()[:, 0])

    merged = reassemble(predictions, specs, a_pad.shape, effective_overlap)
    out = denormalize_bt(crop_to(merged, original), norm)

    both_invalid = ~np.isfinite(a) & ~np.isfinite(b)
    frame = np.where(both_invalid, np.nan, out).astype(np.float32)

    variance: np.ndarray | None = None
    if variances:
        merged_var = reassemble(variances, specs, a_pad.shape, effective_overlap)
        # Normalised variance -> Kelvin^2: the field was scaled by 1/data_range.
        scaled = crop_to(merged_var, original) * float(norm.data_range) ** 2
        variance = np.where(both_invalid, np.nan, scaled).astype(np.float32)
    return frame, variance


def predict_midframe(
    model: FrameInterpolator,
    i0: np.ndarray,
    i2: np.ndarray,
    *,
    device: torch.device,
    norm: NormalizationConfig,
    tile_size: int = 256,
    tile_overlap: int = 32,
    t: float = 0.5,
    batch_size: int = 8,
) -> np.ndarray:
    """Synthesize the frame at normalised time `t` over an arbitrarily large grid."""
    frame, _ = _predict(
        model,
        i0,
        i2,
        device=device,
        norm=norm,
        tile_size=tile_size,
        tile_overlap=tile_overlap,
        t=t,
        batch_size=batch_size,
    )
    return frame


def bisect_pair(
    model: FrameInterpolator,
    i0: np.ndarray,
    i2: np.ndarray,
    *,
    factor: int,
    device: torch.device,
    norm: NormalizationConfig,
    tile_size: int = 256,
    tile_overlap: int = 32,
    batch_size: int = 8,
    want_variance: bool = False,
) -> list[tuple[np.ndarray, np.ndarray | None]] | list[np.ndarray]:
    """Insert `factor - 1` frames between two observations by repeated bisection.

    With `want_variance`, each entry is a (frame, variance) pair instead of a frame.
    """
    if factor < 2 or factor & (factor - 1):
        raise ValueError(f"factor must be a power of two >= 2, got {factor}")

    kwargs = {
        "device": device,
        "norm": norm,
        "tile_size": tile_size,
        "tile_overlap": tile_overlap,
        "batch_size": batch_size,
    }

    def _recurse(
        a: np.ndarray, b: np.ndarray, depth: int
    ) -> list[tuple[np.ndarray, np.ndarray | None]]:
        if depth == 0:
            return []
        mid, var = _predict(model, a, b, t=0.5, want_variance=want_variance, **kwargs)
        return [*_recurse(a, mid, depth - 1), (mid, var), *_recurse(mid, b, depth - 1)]

    pairs = _recurse(i0, i2, factor.bit_length() - 1)
    return pairs if want_variance else [frame for frame, _ in pairs]


def densify(
    frames: Sequence[Frame],
    model: FrameInterpolator,
    *,
    factor: int,
    device: torch.device,
    norm: NormalizationConfig,
    tile_size: int = 256,
    tile_overlap: int = 32,
    batch_size: int = 8,
    want_variance: bool = False,
) -> tuple[list[Frame], list[bool], list[np.ndarray | None]]:
    """Densify a whole series: interleaved frames, synthetic flags, and variances.

    The variance list is aligned with the frames; entries are None for observed
    frames (which carry no model uncertainty) and when the model has no variance
    head.
    """
    ordered = sorted(frames, key=lambda f: f.timestamp)
    if len(ordered) < 2:
        raise ValueError("need at least two frames to interpolate between")

    out: list[Frame] = []
    flags: list[bool] = []
    variances: list[np.ndarray | None] = []

    for left, right in zip(ordered[:-1], ordered[1:], strict=True):
        out.append(left)
        flags.append(False)
        variances.append(None)

        middles = bisect_pair(
            model,
            left.bt,
            right.bt,
            factor=factor,
            device=device,
            norm=norm,
            tile_size=tile_size,
            tile_overlap=tile_overlap,
            batch_size=batch_size,
            want_variance=True,
        )
        gap = (right.timestamp - left.timestamp) / factor
        for k, (bt, var) in enumerate(middles, start=1):
            variances.append(var if want_variance else None)
            out.append(
                Frame(
                    timestamp=left.timestamp + gap * k,
                    bt=bt,
                    sensor=left.sensor,
                    source_path=left.source_path,
                )
            )
            flags.append(True)

    out.append(ordered[-1])
    flags.append(False)
    variances.append(None)
    return out, flags, variances


def interpolate_sequence(
    frames: Sequence[Frame],
    model: FrameInterpolator,
    *,
    factor: int,
    device: torch.device,
    norm: NormalizationConfig,
    tile_size: int = 256,
    tile_overlap: int = 32,
    batch_size: int = 8,
) -> tuple[list[Frame], list[bool]]:
    """Densify a whole series, returning the interleaved frames and their synthetic flags."""
    out, flags, _ = densify(
        frames,
        model,
        factor=factor,
        device=device,
        norm=norm,
        tile_size=tile_size,
        tile_overlap=tile_overlap,
        batch_size=batch_size,
    )
    return out, flags
