"""Per-frame inspector metadata: georeferencing, coverage and cloud class."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from sattsr.geo.grid import TargetGrid
from sattsr.infer.frame_metadata import (
    BASIS_BRACKETING,
    BASIS_INSUFFICIENT,
    BASIS_OBSERVED,
    classification_window,
    frame_metadata,
    grid_bbox,
)
from sattsr.io.base import Frame
from sattsr.io.writer import write_frames_nc

T0 = datetime(2025, 1, 5, tzinfo=timezone.utc)
GRID = TargetGrid(lat_min=10.0, lat_max=14.0, lon_min=70.0, lon_max=74.0, resolution_deg=0.5)


def _write(path: Path, fields: list[np.ndarray], synthetic: list[bool]) -> Path:
    frames = [
        Frame(T0 + timedelta(minutes=5 * i), f.astype(np.float32), "goes19", Path("x.nc"))
        for i, f in enumerate(fields)
    ]
    return write_frames_nc(path, frames, GRID, synthetic=synthetic, model_version="t")


def _field(value: float) -> np.ndarray:
    return np.full(GRID.shape, value, dtype=np.float32)


# ------------------------------------------------------------- classification window


def test_observed_frame_uses_itself_and_its_observed_neighbours():
    assert classification_window([False, True, False, True, False], 2) == (
        [0, 2, 4], BASIS_OBSERVED)


def test_synthetic_frame_uses_only_the_bracketing_observations():
    assert classification_window([False, True, False], 1) == ([0, 2], BASIS_BRACKETING)


def test_factor_four_skips_adjacent_synthetic_frames():
    """At x4 the frames beside a synthetic one are synthetic too; reach past them."""
    flags = [False, True, True, True, False]
    for i in (1, 2, 3):
        window, basis = classification_window(flags, i)
        assert window == [0, 4] and basis == BASIS_BRACKETING


def test_no_window_ever_contains_a_synthetic_frame():
    flags = [False, True, True, True, False, True, False]
    for i in range(len(flags)):
        window, _ = classification_window(flags, i)
        assert not any(flags[k] for k in window), (i, window)


def test_first_observed_frame_pairs_with_the_next_observation():
    assert classification_window([False, True, False], 0) == ([0, 2], BASIS_OBSERVED)


def test_trailing_synthetic_frame_is_left_unclassified():
    """One observation on one side is extrapolation, not a bracket."""
    assert classification_window([False, True], 1) == ([], BASIS_INSUFFICIENT)


def test_a_single_observed_frame_is_left_unclassified():
    assert classification_window([False], 0) == ([], BASIS_INSUFFICIENT)


def test_out_of_range_index_raises():
    with pytest.raises(IndexError):
        classification_window([False, False], 2)


# ------------------------------------------------------------------ georeferencing


def test_bbox_spans_the_outer_cell_edges_not_the_centres():
    assert grid_bbox(GRID.lats, GRID.lons) == pytest.approx([70.0, 10.0, 74.0, 14.0])


def test_bbox_ignores_descending_latitude_order():
    assert grid_bbox(GRID.lats[::-1], GRID.lons) == pytest.approx([70.0, 10.0, 74.0, 14.0])


# -------------------------------------------------------------- whole-frame metadata


def test_coverage_and_nan_count_come_from_the_frame_itself(tmp_path):
    holed = _field(260.0)
    holed[:2, :] = np.nan
    nc = _write(tmp_path / "o.nc", [_field(260.0), holed, _field(260.0)], [False, False, False])

    meta = frame_metadata(nc, 1)
    total = GRID.shape[0] * GRID.shape[1]
    assert meta["pixel_count"] == total
    assert meta["nan_count"] == 2 * GRID.shape[1]
    assert meta["coverage_pct"] == pytest.approx(100.0 * (total - 2 * GRID.shape[1]) / total,
                                                 abs=0.01)
    assert meta["bbox"] == pytest.approx([70.0, 10.0, 74.0, 14.0])


def test_synthetic_pixels_never_reach_the_classifier(tmp_path):
    """A deep-cold synthetic frame between two warm clear observations stays clear.

    Had the synthetic frame been stacked in, a third of the pixels would sit below
    220 K and classify_event would call the scene convective or cyclonic.
    """
    nc = _write(tmp_path / "o.nc", [_field(290.0), _field(200.0), _field(290.0)],
                [False, True, False])
    meta = frame_metadata(nc, 1)
    assert meta["synthetic"] is True
    assert meta["cloud_class"] == "clear"
    assert meta["cloud_class_basis"] == BASIS_BRACKETING
    assert meta["cloud_class_frames"] == [0, 2]


def test_observed_convective_frame_is_classified_as_such(tmp_path):
    cold = _field(290.0)
    cold[:4, :4] = 205.0          # an active cell well above the 1% deep threshold
    cloudy = _field(250.0)        # cloudy but not deep: stratiform on its own
    nc = _write(tmp_path / "o.nc", [cloudy, cold, cloudy], [False, False, False])
    meta = frame_metadata(nc, 1)
    assert meta["cloud_class"] == "convective"
    assert meta["cloud_class_basis"] == BASIS_OBSERVED


def test_unclassifiable_frame_reports_null_not_a_guess(tmp_path):
    nc = _write(tmp_path / "o.nc", [_field(290.0), _field(200.0)], [False, True])
    meta = frame_metadata(nc, 1)
    assert meta["cloud_class"] is None
    assert meta["cloud_class_basis"] == BASIS_INSUFFICIENT
    assert meta["cloud_class_frames"] == []


def test_frame_out_of_range_raises(tmp_path):
    nc = _write(tmp_path / "o.nc", [_field(290.0), _field(290.0)], [False, False])
    with pytest.raises(IndexError):
        frame_metadata(nc, 5)
