"""Winds derived from frames, and their comparison with an operational product."""

from __future__ import annotations

import math

import numpy as np
import pytest

from sattsr.eval.amv import (
    AMV,
    MAX_PLAUSIBLE_SPEED_MS,
    METRES_PER_DEGREE,
    compare_amvs,
    direction_difference,
    extract_amvs,
    pixel_flow_to_wind,
    read_dmw,
)
from sattsr.geo.grid import TargetGrid

GRID = TargetGrid(lat_min=0.0, lat_max=8.0, lon_min=0.0, lon_max=8.0, resolution_deg=0.05)


# ------------------------------------------------------------------- conventions


def test_a_wind_blowing_east_has_positive_u_and_comes_from_the_west():
    wind = AMV(lat=0.0, lon=0.0, u=10.0, v=0.0)
    assert wind.speed == pytest.approx(10.0)
    assert wind.direction == pytest.approx(270.0)  # westerly


def test_a_northward_wind_comes_from_the_south():
    assert AMV(lat=0.0, lon=0.0, u=0.0, v=5.0).direction == pytest.approx(180.0)


def test_pixel_motion_becomes_metres_per_second():
    # One pixel east per 600 s at the equator: 0.05 deg of longitude.
    u, v = pixel_flow_to_wind(1.0, 0.0, 0.0, resolution_deg=0.05, dt_seconds=600.0)
    assert u == pytest.approx(0.05 * METRES_PER_DEGREE / 600.0, rel=1e-6)
    assert v == pytest.approx(0.0)


def test_rows_increase_southward_so_positive_dy_is_a_southward_wind():
    """The grid's latitudes descend with row index; getting this wrong flips v."""
    _, v = pixel_flow_to_wind(0.0, 1.0, 0.0, resolution_deg=0.05, dt_seconds=600.0)
    assert v < 0


def test_longitude_degrees_shrink_with_latitude():
    u_eq, _ = pixel_flow_to_wind(1.0, 0.0, 0.0, resolution_deg=0.05, dt_seconds=600.0)
    u_60, _ = pixel_flow_to_wind(1.0, 0.0, 60.0, resolution_deg=0.05, dt_seconds=600.0)
    assert u_60 == pytest.approx(u_eq * 0.5, rel=1e-3)


def test_a_zero_time_step_is_rejected():
    with pytest.raises(ValueError):
        pixel_flow_to_wind(1.0, 0.0, 0.0, resolution_deg=0.05, dt_seconds=0.0)


# --------------------------------------------------------------------- tracking


def _cloud_field(shift_x: int = 0, shift_y: int = 0) -> np.ndarray:
    """A cold blob on a warm background, displaced by the given pixels."""
    field = np.full(GRID.shape, 290.0, dtype=np.float32)
    rows, cols = GRID.shape
    yy, xx = np.mgrid[0:rows, 0:cols]
    blob = np.exp(
        -(((xx - (cols // 2 + shift_x)) ** 2 + (yy - (rows // 2 + shift_y)) ** 2) / 900.0)
    )
    return (field - 80.0 * blob).astype(np.float32)


def test_a_cloud_moving_east_yields_an_eastward_wind():
    winds = extract_amvs(
        _cloud_field(), _cloud_field(shift_x=6), GRID, dt_seconds=600.0, data_range=150.0, step=16
    )
    assert winds, "a moving cloud should produce vectors"
    assert np.mean([w.u for w in winds]) > 0
    assert abs(np.mean([w.v for w in winds])) < abs(np.mean([w.u for w in winds]))


def test_a_cloud_moving_north_yields_a_northward_wind():
    # Northward means towards smaller row indices on this grid.
    winds = extract_amvs(
        _cloud_field(), _cloud_field(shift_y=-6), GRID, dt_seconds=600.0, data_range=150.0, step=16
    )
    assert winds and np.mean([w.v for w in winds]) > 0


def test_clear_sky_produces_no_vectors():
    clear = np.full(GRID.shape, 295.0, dtype=np.float32)
    assert extract_amvs(clear, clear, GRID, dt_seconds=600.0, data_range=150.0, step=16) == []


def test_pixels_with_missing_data_are_skipped():
    a, b = _cloud_field(), _cloud_field(shift_x=4)
    a[:, :] = np.nan
    assert extract_amvs(a, b, GRID, dt_seconds=600.0, data_range=150.0, step=16) == []


def test_mismatched_shapes_are_rejected():
    with pytest.raises(ValueError):
        extract_amvs(
            _cloud_field(),
            np.zeros((4, 4), dtype=np.float32),
            GRID,
            dt_seconds=600.0,
            data_range=150.0,
        )


def test_physically_impossible_speeds_are_dropped():
    """A one-second gap turns any displacement into a jet; none of it is real."""
    winds = extract_amvs(
        _cloud_field(), _cloud_field(shift_x=6), GRID, dt_seconds=1.0, data_range=150.0, step=16
    )
    assert all(w.speed <= MAX_PLAUSIBLE_SPEED_MS for w in winds)


# ------------------------------------------------------------------- comparison


def test_direction_difference_wraps_around_north():
    assert direction_difference(350.0, 10.0) == pytest.approx(20.0)
    assert direction_difference(10.0, 350.0) == pytest.approx(20.0)
    assert direction_difference(0.0, 180.0) == pytest.approx(180.0)


def test_identical_winds_score_a_perfect_match():
    winds = [AMV(1.0, 1.0, 10.0, 0.0), AMV(2.0, 2.0, 0.0, -8.0)]
    result = compare_amvs(winds, winds)
    assert result["matched"] == 2
    assert result["speed_bias"] == pytest.approx(0.0)
    assert result["direction_mae"] == pytest.approx(0.0)
    assert result["vector_rmse"] == pytest.approx(0.0)


def test_a_fast_bias_shows_up_as_a_positive_speed_bias():
    derived = [AMV(1.0, 1.0, 12.0, 0.0)]
    reference = [AMV(1.0, 1.0, 10.0, 0.0)]
    result = compare_amvs(derived, reference)
    assert result["speed_bias"] == pytest.approx(2.0)
    assert result["vector_rmse"] == pytest.approx(2.0)


def test_winds_too_far_apart_do_not_match():
    result = compare_amvs([AMV(0.0, 0.0, 5.0, 0.0)], [AMV(20.0, 20.0, 5.0, 0.0)], radius_km=50)
    assert result["matched"] == 0
    assert result["speed_bias"] is None and result["derived"] == 1


def test_comparison_reports_counts_even_with_no_reference():
    result = compare_amvs([AMV(0.0, 0.0, 5.0, 0.0)], [])
    assert result == {**result, "matched": 0, "reference": 0, "vector_rmse": None}


# ------------------------------------------------- reading the operational product


def _write_dmw(path, lat, lon, speed, direction, dqf):
    import xarray as xr

    xr.Dataset(
        {
            "wind_speed": ("obs", np.array(speed, dtype=np.float32)),
            "wind_direction": ("obs", np.array(direction, dtype=np.float32)),
            "DQF": ("obs", np.array(dqf, dtype=np.int8)),
            "lat": ("obs", np.array(lat, dtype=np.float32)),
            "lon": ("obs", np.array(lon, dtype=np.float32)),
        }
    ).to_netcdf(path)
    return path


def test_dmw_winds_are_converted_to_vectors(tmp_path):
    # A 10 m/s wind from the west (270) blows eastward: u = +10.
    path = _write_dmw(tmp_path / "dmw.nc", [4.0], [4.0], [10.0], [270.0], [0])
    winds = read_dmw(path, GRID)
    assert len(winds) == 1
    assert winds[0].u == pytest.approx(10.0, abs=1e-4)
    assert winds[0].v == pytest.approx(0.0, abs=1e-4)


def test_poor_quality_retrievals_are_dropped(tmp_path):
    path = _write_dmw(
        tmp_path / "dmw.nc", [4.0, 4.5], [4.0, 4.5], [10.0, 20.0], [270.0, 90.0], [0, 1]
    )
    assert len(read_dmw(path, GRID)) == 1


def test_winds_outside_the_grid_are_dropped(tmp_path):
    path = _write_dmw(
        tmp_path / "dmw.nc", [4.0, 40.0], [4.0, 40.0], [10.0, 10.0], [270.0, 270.0], [0, 0]
    )
    assert len(read_dmw(path, GRID)) == 1
    assert len(read_dmw(path, None)) == 2


def test_a_southerly_wind_reads_as_northward_motion(tmp_path):
    """ "From 180" means blowing towards the north: v positive."""
    path = _write_dmw(tmp_path / "dmw.nc", [4.0], [4.0], [7.0], [180.0], [0])
    wind = read_dmw(path, GRID)[0]
    assert wind.v == pytest.approx(7.0, abs=1e-4)
    assert wind.direction == pytest.approx(180.0, abs=1e-3)
    assert math.isclose(wind.speed, 7.0, abs_tol=1e-4)
