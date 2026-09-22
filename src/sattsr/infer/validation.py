"""Holdout validation runs: interpolate across real frames, then compare against them.

A normal run densifies every observation it is given, so its synthetic frames have
nothing to be checked against. A holdout run feeds the model only every `factor`-th
observation. The observations it skipped then sit exactly where the synthetic frames
land -- the problem statement's "take 00:00 and 00:20, output 00:10" -- and become
per-pixel ground truth.

Truth is matched by timestamp, never by position. `interpolate_sequence` bisects any
gap evenly, so across a hole in the record a synthetic frame can land where no
observation exists; such frames simply get no truth instead of a mismatched one.

Everything is written beside the run, never into `output.nc`, which stays the clean
deliverable product:

  validation.nc      truth and Farneback fields on the output's time axis (NaN where
                     a frame has no truth), plus a `has_truth` flag
  validation.json    per-frame metrics for the model and Farneback against truth
"""

from __future__ import annotations

import json
from collections.abc import Sequence
from datetime import timedelta
from pathlib import Path
from typing import Any

import numpy as np

from sattsr.eval.baselines import run_baseline
from sattsr.eval.metrics import metric_suite
from sattsr.geo.grid import TargetGrid
from sattsr.io.base import Frame

VALIDATION_NC = "validation.nc"
VALIDATION_JSON = "validation.json"

#: Reference series stored in validation.nc, besides the model output itself.
REFERENCE_KINDS = ("truth", "farneback")


def split_holdout(frames: Sequence[Frame], factor: int) -> tuple[list[Frame], list[Frame]]:
    """Every `factor`-th frame is model input; the rest are held out as truth.

    Trailing frames that cannot close a full input interval are dropped from the
    inputs (and so never receive a synthetic neighbour); they stay in `held_out`,
    unused, rather than being silently extrapolated to.
    """
    if factor < 2:
        raise ValueError(f"holdout needs factor >= 2, got {factor}")
    ordered = sorted(frames, key=lambda f: f.timestamp)
    usable = ((len(ordered) - 1) // factor) * factor + 1
    if usable < factor + 1:
        raise ValueError(
            f"holdout at factor {factor} needs at least {factor + 1} frames, got {len(ordered)}"
        )
    inputs = ordered[:usable:factor]
    input_ids = {id(f) for f in inputs}
    held_out = [f for f in ordered if id(f) not in input_ids]
    return inputs, held_out


def match_truth(
    timestamps: Sequence, held_out: Sequence[Frame], *, tolerance: timedelta
) -> dict[int, Frame]:
    """Map output indices to the held-out observation at the same time, if any."""
    matched: dict[int, Frame] = {}
    for i, ts in enumerate(timestamps):
        best = min(held_out, key=lambda f: abs(f.timestamp - ts), default=None)
        if best is not None and abs(best.timestamp - ts) <= tolerance:
            matched[i] = best
    return matched


def _bracket(flags: Sequence[bool], index: int) -> tuple[int, int]:
    """The observed output indices either side of synthetic frame `index`."""
    left = max(k for k in range(index) if not flags[k])
    right = min(k for k in range(index + 1, len(flags)) if not flags[k])
    return left, right


def build_validation(
    frames: Sequence[Frame],
    flags: Sequence[bool],
    held_out: Sequence[Frame],
    *,
    cadence_minutes: float,
    data_range: float,
) -> tuple[np.ndarray, np.ndarray, list[dict[str, Any]]]:
    """Truth and Farneback stacks on the output time axis, and per-frame metrics.

    Farneback is run between the same two observations the model interpolated
    between, at the same fractional time, so the comparison is like for like.
    """
    shape = (len(frames), *frames[0].bt.shape)
    truth = np.full(shape, np.nan, dtype=np.float32)
    farneback = np.full(shape, np.nan, dtype=np.float32)
    # Half the native cadence: tight enough that a frame can only match its own slot.
    tolerance = timedelta(minutes=cadence_minutes / 2)
    matched = match_truth([f.timestamp for f in frames], held_out, tolerance=tolerance)

    records: list[dict[str, Any]] = []
    for i, flag in enumerate(flags):
        if not flag or i not in matched:
            continue
        left, right = _bracket(flags, i)
        span = (frames[right].timestamp - frames[left].timestamp).total_seconds()
        t = (frames[i].timestamp - frames[left].timestamp).total_seconds() / span
        fb = run_baseline("farneback", frames[left].bt, frames[right].bt, t, data_range=data_range)

        truth[i] = matched[i].bt
        farneback[i] = fb
        records.append({
            "index": i,
            "t": round(t, 6),
            "truth_timestamp": matched[i].timestamp.isoformat(),
            "bracket": [left, right],
            "model": _clean(metric_suite(frames[i].bt, matched[i].bt, data_range=data_range)),
            "farneback": _clean(metric_suite(fb, matched[i].bt, data_range=data_range)),
        })
    return truth, farneback, records


def _clean(metrics: dict[str, float]) -> dict[str, float | None]:
    return {k: (float(v) if np.isfinite(v) else None) for k, v in metrics.items()}


def write_validation(
    run_dir: str | Path,
    frames: Sequence[Frame],
    truth: np.ndarray,
    farneback: np.ndarray,
    records: list[dict[str, Any]],
    grid: TargetGrid,
    *,
    factor: int,
    cadence_minutes: float,
) -> Path:
    """Write validation.nc and validation.json beside the run's output."""
    import pandas as pd
    import xarray as xr

    root = Path(run_dir)
    times = pd.DatetimeIndex([f.timestamp for f in frames]).tz_convert("UTC").tz_localize(None)
    has_truth = np.isfinite(truth).any(axis=(1, 2)).astype(np.int8)
    attrs = {"units": "K", "long_name": ""}
    ds = xr.Dataset(
        {
            "truth": (("time", "lat", "lon"), truth,
                      {**attrs, "long_name": "held-out observed brightness temperature"}),
            "farneback": (("time", "lat", "lon"), farneback,
                          {**attrs, "long_name": "Farneback optical-flow interpolation"}),
            "has_truth": (("time",), has_truth, {"long_name": "1 where a held-out observation matches"}),
        },
        coords={"time": times, "lat": grid.lats, "lon": grid.lons},
        attrs={
            "Conventions": "CF-1.8",
            "title": "Holdout validation fields for a sattsr run",
            "comment": "Truth is the observation the model was not given; NaN where none exists.",
            "interpolation_factor": factor,
            "native_cadence_minutes": cadence_minutes,
        },
    )
    encoding = {v: {"zlib": True, "complevel": 4} for v in REFERENCE_KINDS}
    ds.to_netcdf(root / VALIDATION_NC, encoding=encoding)
    (root / VALIDATION_JSON).write_text(
        json.dumps({"factor": factor, "native_cadence_minutes": cadence_minutes,
                    "frames": records}, indent=2),
        encoding="utf-8",
    )
    return root / VALIDATION_NC


def render_validation_frames(run_dir: str | Path, *, vmin: float = 180.0, vmax: float = 310.0) -> int:
    """Render truth and Farneback frames with the same colour scale as `frames/`."""
    import xarray as xr

    from sattsr.viz.frames import save_png

    root = Path(run_dir)
    path = root / VALIDATION_NC
    if not path.exists():
        return 0
    written = 0
    with xr.open_dataset(path) as ds:
        has = np.asarray(ds["has_truth"].values).astype(bool)
        for kind in REFERENCE_KINDS:
            out = root / f"frames_{kind}"
            out.mkdir(exist_ok=True)
            for i in np.flatnonzero(has):
                save_png(np.asarray(ds[kind].isel(time=int(i)).values), out / f"{int(i):03d}.png",
                         vmin=vmin, vmax=vmax)
                written += 1
    return written
