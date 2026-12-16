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

#: Pixels are subsampled before binning: a 25-frame run holds ~25M of them, and the
#: bin means are identical to three decimals at this stride.
RELIABILITY_STRIDE = 7
RELIABILITY_BINS = 10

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
    variance: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray, list[dict[str, Any]], list[dict[str, float]]]:
    """Truth and Farneback stacks, per-frame metrics, and reliability bins.

    Farneback is run between the same two observations the model interpolated
    between, at the same fractional time, so the comparison is like for like.
    `variance` (K^2, aligned with the frames) turns on the calibration bins.
    """
    shape = (len(frames), *frames[0].bt.shape)
    truth = np.full(shape, np.nan, dtype=np.float32)
    farneback = np.full(shape, np.nan, dtype=np.float32)
    # Half the native cadence: tight enough that a frame can only match its own slot.
    tolerance = timedelta(minutes=cadence_minutes / 2)
    matched = match_truth([f.timestamp for f in frames], held_out, tolerance=tolerance)

    records: list[dict[str, Any]] = []
    sigmas: list[np.ndarray] = []
    errors: list[np.ndarray] = []
    for i, flag in enumerate(flags):
        if not flag or i not in matched:
            continue
        left, right = _bracket(flags, i)
        span = (frames[right].timestamp - frames[left].timestamp).total_seconds()
        t = (frames[i].timestamp - frames[left].timestamp).total_seconds() / span
        fb = run_baseline("farneback", frames[left].bt, frames[right].bt, t, data_range=data_range)

        truth[i] = matched[i].bt
        farneback[i] = fb
        if variance is not None:
            step = RELIABILITY_STRIDE
            sigmas.append(np.sqrt(np.asarray(variance[i])[::step, ::step]))
            errors.append((frames[i].bt - matched[i].bt)[::step, ::step])
        records.append(
            {
                "index": i,
                "t": round(t, 6),
                "truth_timestamp": matched[i].timestamp.isoformat(),
                "bracket": [left, right],
                "model": _clean(metric_suite(frames[i].bt, matched[i].bt, data_range=data_range)),
                "farneback": _clean(metric_suite(fb, matched[i].bt, data_range=data_range)),
            }
        )

    reliability = (
        reliability_bins(
            np.concatenate([s.ravel() for s in sigmas]), np.concatenate([e.ravel() for e in errors])
        )
        if sigmas
        else []
    )
    return truth, farneback, records, reliability


def calibration_error(bins: Sequence[dict[str, float]]) -> float:
    """Population-weighted mean gap between claimed sigma and observed RMS error, in K.

    The regression analogue of expected calibration error. Zero means the predicted
    uncertainty matches the error actually made; the sign is deliberately discarded,
    because over- and under-confidence are both failures and must not cancel.
    """
    rows = [b for b in bins if b.get("n", 0) > 0]
    if not rows:
        return float("nan")
    total = float(sum(b["n"] for b in rows))
    return float(sum(b["n"] * abs(b["predicted"] - b["observed"]) for b in rows) / total)


def z_scores(error: np.ndarray, sigma: np.ndarray) -> np.ndarray:
    """Errors in units of their own predicted sigma, non-finite pixels dropped.

    For an honest Gaussian variance these have unit spread, so the standard deviation
    says which way a model is wrong: above 1 is overconfident, below 1 timid. The
    binned diagram shows where the miscalibration sits; this single number says which
    direction it runs.
    """
    e = np.asarray(error, dtype=np.float64).ravel()
    s = np.asarray(sigma, dtype=np.float64).ravel()
    ok = np.isfinite(e) & np.isfinite(s) & (s > 0)
    return e[ok] / s[ok]


def reliability_bins(
    sigma: np.ndarray, error: np.ndarray, *, bins: int = RELIABILITY_BINS
) -> list[dict[str, float]]:
    """Predicted sigma against the error actually observed, in equal-count bins.

    Observed error is the RMS of the bin, not the mean absolute error: for a
    calibrated Gaussian the RMS equals sigma, so "on the diagonal" means
    "calibrated". Mean |error| would be 0.8 * sigma and would sit below the
    diagonal even for a perfect model.
    """
    s = np.asarray(sigma, dtype=np.float64).ravel()
    e = np.asarray(error, dtype=np.float64).ravel()
    ok = np.isfinite(s) & np.isfinite(e) & (s > 0)
    s, e = s[ok], e[ok]
    if s.size < bins:
        return []

    edges = np.unique(np.quantile(s, np.linspace(0, 1, bins + 1)))
    if edges.size < 2:
        # A model that predicts one sigma everywhere still has a calibration to
        # report ("you claim 1 K; the error is 3 K"), it just has one bin.
        groups = [np.ones(s.size, dtype=bool)]
    else:
        index = np.clip(np.searchsorted(edges, s, side="right") - 1, 0, edges.size - 2)
        groups = [index == b for b in range(edges.size - 1)]

    out: list[dict[str, float]] = []
    for sel in groups:
        n = int(sel.sum())
        if n < 10:
            continue
        out.append(
            {
                "predicted": float(s[sel].mean()),
                "observed": float(np.sqrt((e[sel] ** 2).mean())),
                "n": n,
            }
        )
    return out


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
    reliability: list[dict[str, float]] | None = None,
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
            "truth": (
                ("time", "lat", "lon"),
                truth,
                {**attrs, "long_name": "held-out observed brightness temperature"},
            ),
            "farneback": (
                ("time", "lat", "lon"),
                farneback,
                {**attrs, "long_name": "Farneback optical-flow interpolation"},
            ),
            "has_truth": (
                ("time",),
                has_truth,
                {"long_name": "1 where a held-out observation matches"},
            ),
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
        json.dumps(
            {
                "factor": factor,
                "native_cadence_minutes": cadence_minutes,
                "frames": records,
                "reliability": reliability or [],
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    return root / VALIDATION_NC


def render_validation_frames(
    run_dir: str | Path, *, vmin: float = 180.0, vmax: float = 310.0
) -> int:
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
                save_png(
                    np.asarray(ds[kind].isel(time=int(i)).values),
                    out / f"{int(i):03d}.png",
                    vmin=vmin,
                    vmax=vmax,
                )
                written += 1
    return written
