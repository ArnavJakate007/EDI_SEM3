"""Holdout validation runs: skipped observations become ground truth."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest
import torch
import xarray as xr

from sattsr.infer.pipeline import read_manifest, run_inference
from sattsr.infer.validation import (
    VALIDATION_JSON,
    VALIDATION_NC,
    build_validation,
    match_truth,
    reliability_bins,
    render_validation_frames,
    split_holdout,
)
from sattsr.io.base import Frame
from tests.conftest import make_goes_series
from tests.infer.test_pipeline import _checkpoint, _config

T0 = datetime(2025, 1, 5, tzinfo=UTC)


def _mins(frames: list[Frame]) -> list[int]:
    return [int((f.timestamp - T0).total_seconds() // 60) for f in frames]


def _frames(minutes: list[int], shape=(32, 32)) -> list[Frame]:
    return [
        Frame(
            T0 + timedelta(minutes=m),
            np.full(shape, 250.0 + m / 10, dtype=np.float32),
            "goes19",
            Path("x.nc"),
        )
        for m in minutes
    ]


# ----------------------------------------------------------------------- splitting


def test_every_other_frame_is_input_the_rest_is_truth():
    inputs, held = split_holdout(_frames([0, 10, 20, 30, 40]), 2)
    assert _mins(inputs) == [0, 20, 40]
    assert _mins(held) == [10, 30]


def test_trailing_frames_that_cannot_close_an_interval_are_not_inputs():
    inputs, held = split_holdout(_frames([0, 10, 20, 30]), 2)
    assert _mins(inputs) == [0, 20]
    assert _mins(held) == [10, 30]


def test_factor_four_keeps_three_truths_per_interval():
    inputs, held = split_holdout(_frames(list(range(0, 90, 10))), 4)
    assert _mins(inputs) == [0, 40, 80]
    assert len(held) == 6


def test_holdout_rejects_factor_one_and_too_few_frames():
    with pytest.raises(ValueError):
        split_holdout(_frames([0, 10, 20]), 1)
    with pytest.raises(ValueError):
        split_holdout(_frames([0, 10]), 2)


# ------------------------------------------------------------------------ matching


def test_truth_is_matched_by_time_not_position():
    """Across a gap the model bisects evenly; no observation sits there, so no truth."""
    held = _frames([10, 30])
    stamps = [T0 + timedelta(minutes=m) for m in (0, 10, 20, 40, 60)]
    matched = match_truth(stamps, held, tolerance=timedelta(minutes=5))
    assert set(matched) == {1}
    assert matched[1].timestamp == T0 + timedelta(minutes=10)


def test_synthetic_frame_in_a_gap_gets_no_truth():
    # Inputs at 0, 20, 60 (a gap); synthetic at 10 and 40; truth only exists at 10.
    frames = _frames([0, 10, 20, 40, 60])
    flags = [False, True, False, True, False]
    truth, farneback, records, _ = build_validation(
        frames,
        flags,
        _frames([10, 30, 50]),
        cadence_minutes=10,
        data_range=150.0,
    )
    assert [r["index"] for r in records] == [1]
    assert np.isfinite(truth[1]).all() and np.isnan(truth[3]).all()
    assert np.isnan(truth[0]).all(), "observed frames carry no truth"


def test_farneback_uses_the_same_bracket_and_fraction_as_the_model():
    frames = _frames([0, 10, 20, 30, 40])
    flags = [False, True, True, True, False]  # factor 4
    _, farneback, records, _ = build_validation(
        frames,
        flags,
        _frames([10, 20, 30]),
        cadence_minutes=10,
        data_range=150.0,
    )
    assert [r["t"] for r in records] == [0.25, 0.5, 0.75]
    assert all(r["bracket"] == [0, 4] for r in records)
    assert np.isfinite(farneback[2]).all()


def test_records_hold_model_and_farneback_metrics():
    frames = _frames([0, 10, 20])
    frames[1] = Frame(frames[1].timestamp, frames[1].bt + 1.0, "goes19", Path("x.nc"))
    _, _, records, _ = build_validation(
        frames,
        [False, True, False],
        _frames([10]),
        cadence_minutes=10,
        data_range=150.0,
    )
    model = records[0]["model"]
    assert set(model) == {"mse", "mae", "rmse", "psnr", "ssim", "fsim"}
    assert model["rmse"] == pytest.approx(1.0, abs=1e-5)


# ---------------------------------------------------------------------- end to end


def _holdout_run(tmp_path):
    raw = tmp_path / "raw"
    make_goes_series(raw, 5, step_minutes=30, size=48)
    out = tmp_path / "runs" / "val"
    manifest = run_inference(
        _config(tmp_path),
        input_dir=raw,
        output_dir=out,
        checkpoint=_checkpoint(tmp_path),
        factor=2,
        device=torch.device("cpu"),
        holdout=True,
    )
    return manifest, out


def test_holdout_run_writes_validation_beside_an_untouched_output(tmp_path):
    manifest, out = _holdout_run(tmp_path)

    assert manifest.holdout is True
    assert manifest.validation_nc == VALIDATION_NC
    # 5 observations at 30 min -> inputs at 0/60/120, synthetic at 30/90.
    assert manifest.n_original == 3 and manifest.n_synthetic == 2
    assert manifest.input_cadence_minutes == pytest.approx(60.0)
    assert manifest.output_cadence_minutes == pytest.approx(30.0)

    with xr.open_dataset(out / VALIDATION_NC) as ds:
        assert list(ds["has_truth"].values) == [0, 1, 0, 1, 0]
        assert ds["truth"].shape == ds["farneback"].shape
    with xr.open_dataset(out / "output.nc") as ds:
        assert "truth" not in ds.data_vars, "the deliverable product must stay clean"

    records = json.loads((out / VALIDATION_JSON).read_text(encoding="utf-8"))["frames"]
    assert [r["index"] for r in records] == [1, 3]


def test_manifest_round_trips_the_holdout_fields(tmp_path):
    manifest, out = _holdout_run(tmp_path)
    assert read_manifest(out) == manifest


def test_reference_frames_render_for_every_truth_frame(tmp_path):
    _, out = _holdout_run(tmp_path)
    assert render_validation_frames(out) == 4  # 2 frames x truth + farneback
    assert sorted(p.name for p in (out / "frames_truth").iterdir()) == ["001.png", "003.png"]


def test_a_normal_run_writes_no_validation(tmp_path):
    raw = tmp_path / "raw"
    make_goes_series(raw, 3, step_minutes=30, size=48)
    out = tmp_path / "runs" / "plain"
    manifest = run_inference(
        _config(tmp_path),
        input_dir=raw,
        output_dir=out,
        checkpoint=_checkpoint(tmp_path),
        factor=2,
        device=torch.device("cpu"),
    )
    assert manifest.holdout is False and manifest.validation_nc is None
    assert not (out / VALIDATION_NC).exists()
    assert render_validation_frames(out) == 0


# -------------------------------------------------------------- calibration bins


def test_a_calibrated_model_lands_on_the_diagonal():
    """Errors drawn with the predicted sigma must give observed RMS ~= sigma."""
    rng = np.random.default_rng(0)
    sigma = np.repeat(np.array([0.5, 1.0, 2.0, 4.0]), 4000)
    error = rng.normal(0.0, sigma)

    bins = reliability_bins(sigma, error, bins=4)
    assert len(bins) == 4
    for b in bins:
        assert b["observed"] == pytest.approx(b["predicted"], rel=0.08)


def test_an_overconfident_model_sits_above_the_diagonal():
    rng = np.random.default_rng(1)
    sigma = np.full(8000, 1.0)
    error = rng.normal(0.0, 3.0, size=8000)  # three times the claimed spread
    bins = reliability_bins(sigma, error, bins=4)
    assert bins and all(b["observed"] > b["predicted"] * 2 for b in bins)


def test_bins_ignore_nan_and_zero_sigma_pixels():
    sigma = np.array([np.nan, 0.0, 1.0, 1.0, 1.0] * 40, dtype=np.float64)
    error = np.array([5.0, 5.0, 1.0, -1.0, 1.0] * 40, dtype=np.float64)
    bins = reliability_bins(sigma, error, bins=2)
    assert bins and all(b["predicted"] == pytest.approx(1.0) for b in bins)
    assert sum(b["n"] for b in bins) == 120


def test_no_bins_without_enough_pixels():
    assert reliability_bins(np.array([1.0, 2.0]), np.array([0.1, 0.2])) == []
