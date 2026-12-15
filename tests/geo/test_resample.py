from __future__ import annotations

import numpy as np
import pyproj
import pytest

from sattsr.geo.grid import TargetGrid
from sattsr.geo.resample import (
    GeosProjection,
    MercatorProjection,
    bilinear_sample,
    coverage_fraction,
    regrid_geos,
    regrid_latlon,
    regrid_mercator,
    regrid_scattered,
)

#: Real CF Projection_Information attributes and real X/Y range from
#: 3RIMG_01JAN2024_1015_L1C_ASIA_MER_V01R00.h5 -- an actual downloaded, MOSDAC-served
#: INSAT-3DR L1C "MER" sector file, not a synthetic one. The 4 corner lat/lon pairs
#: below are the file's OWN stated attributes (`upper_left_lat_lon`, etc.), read once
#: and never recomputed, so a correct projection is checked against ground truth that
#: did not come from this project's own code.
_INSAT_MER_PARAMS = dict(
    longitude_of_origin=77.25, standard_parallel=17.75,
    semi_major_axis=6378137.0, semi_minor_axis=6356752.3142,
    false_easting=0.0, false_northing=0.0,
)
# (easting_m, northing_m) -> (lat_deg, lon_deg), all four corners from the real file.
_INSAT_MER_CORNERS = [
    ((-3473242.733735, 5401854.420193), (45.5, 44.5)),   # upper_left
    ((3473242.733735, 5401854.420193), (45.5, 110.0)),    # upper_right
    ((-3473242.733735, -1058893.6874970002), (-10.0, 44.5)),   # lower_left
    ((3473242.733735, -1058893.6874970002), (-10.0, 110.0)),   # lower_right
]


def _insat_mer_projection(w: int = 1737, h: int = 1616) -> MercatorProjection:
    x = np.linspace(-3473242.733735, 3473242.733735, w)
    y = np.linspace(5401854.420193, -1058893.6874970002, h)  # descending, as in the file
    return MercatorProjection(x=x, y=y, **_INSAT_MER_PARAMS)


def test_bilinear_sample_is_exact_on_integer_positions():
    src = np.arange(12, dtype=np.float32).reshape(3, 4)
    out = bilinear_sample(src, np.array([[0.0, 2.0]]), np.array([[1.0, 3.0]]))
    np.testing.assert_allclose(out, [[1.0, 11.0]])


def test_bilinear_sample_interpolates_midpoints():
    src = np.array([[0.0, 10.0], [20.0, 30.0]], dtype=np.float32)
    out = bilinear_sample(src, np.array([[0.5]]), np.array([[0.5]]))
    assert out[0, 0] == pytest.approx(15.0)


def test_bilinear_sample_returns_nan_outside_bounds():
    src = np.ones((3, 3), dtype=np.float32)
    out = bilinear_sample(src, np.array([[-1.0, 5.0, np.nan]]), np.array([[1.0, 1.0, 1.0]]))
    assert np.all(np.isnan(out))


def test_regrid_latlon_preserves_a_constant_field():
    src_lats = np.linspace(50.0, 0.0, 51)          # descending on purpose
    src_lons = np.linspace(55.0, 115.0, 61)
    src = np.full((51, 61), 250.0, dtype=np.float32)
    grid = TargetGrid(lat_min=10.0, lat_max=20.0, lon_min=70.0, lon_max=80.0, resolution_deg=1.0)
    out = regrid_latlon(src, src_lats, src_lons, grid)
    assert out.shape == grid.shape
    assert out.dtype == np.float32
    np.testing.assert_allclose(out, 250.0, rtol=1e-5)


def test_regrid_latlon_marks_uncovered_area_nan():
    src_lats = np.linspace(20.0, 10.0, 11)
    src_lons = np.linspace(70.0, 80.0, 11)
    src = np.full((11, 11), 250.0, dtype=np.float32)
    grid = TargetGrid(lat_min=30.0, lat_max=40.0, lon_min=70.0, lon_max=80.0, resolution_deg=1.0)
    assert np.all(np.isnan(regrid_latlon(src, src_lats, src_lons, grid)))


def test_regrid_scattered_picks_nearest_neighbour():
    lat2d, lon2d = np.meshgrid(
        np.linspace(20.0, 10.0, 21), np.linspace(70.0, 80.0, 21), indexing="ij"
    )
    src = lat2d.astype(np.float32)
    grid = TargetGrid(lat_min=12.0, lat_max=18.0, lon_min=72.0, lon_max=78.0, resolution_deg=1.0)
    out = regrid_scattered(src, lat2d, lon2d, grid, max_distance_deg=1.0)
    assert out.shape == grid.shape
    lat_t, _ = grid.meshgrid()
    np.testing.assert_allclose(out, lat_t, atol=0.6)


def _fake_geos_projection() -> GeosProjection:
    """A 1000x1000 scan-angle grid spanning +/- 0.08 rad about nadir at 82 E."""
    ang = np.linspace(-0.08, 0.08, 1000)
    return GeosProjection(
        satellite_height=35786023.0,
        longitude_of_origin=82.0,
        semi_major_axis=6378137.0,
        semi_minor_axis=6356752.31414,
        sweep_axis="y",
        x=ang,
        y=-ang,           # y decreases downward, as in real ABI files
    )


def test_regrid_geos_recovers_a_monotonic_ramp():
    proj = _fake_geos_projection()
    src = np.tile(np.arange(1000, dtype=np.float32), (1000, 1))   # value == column index
    grid = TargetGrid(lat_min=10.0, lat_max=20.0, lon_min=75.0, lon_max=85.0, resolution_deg=1.0)
    out = regrid_geos(src, proj, grid)
    assert out.shape == grid.shape
    assert np.isfinite(out).all()
    assert np.all(np.diff(out, axis=1) > 0)      # east -> higher column index


def test_regrid_geos_returns_nan_off_disk():
    proj = _fake_geos_projection()
    src = np.ones((1000, 1000), dtype=np.float32)
    grid = TargetGrid(
        lat_min=-5.0, lat_max=5.0, lon_min=-100.0, lon_max=-90.0, resolution_deg=1.0
    )   # opposite side of the Earth
    assert np.all(np.isnan(regrid_geos(src, proj, grid)))


# --------------------------------------------------------------- coverage_fraction


def test_coverage_fraction_counts_valid_pixels():
    frame = np.array([[1.0, np.nan], [2.0, 3.0]], dtype=np.float32)
    assert coverage_fraction(frame) == pytest.approx(0.75)


def test_coverage_fraction_is_one_for_a_fully_valid_frame():
    assert coverage_fraction(np.zeros((8, 8), dtype=np.float32)) == pytest.approx(1.0)


def test_coverage_fraction_is_zero_for_an_all_nan_frame():
    assert coverage_fraction(np.full((8, 8), np.nan, dtype=np.float32)) == 0.0


def test_coverage_fraction_handles_an_empty_array():
    assert coverage_fraction(np.array([], dtype=np.float32)) == 0.0


def test_coverage_fraction_tracks_a_growing_nan_region():
    """Monotonic in the amount of missing data, which is what the gate relies on."""
    frame = np.zeros((10, 10), dtype=np.float32)
    previous = coverage_fraction(frame)
    for rows in (2, 5, 8):
        blanked = frame.copy()
        blanked[:rows, :] = np.nan
        current = coverage_fraction(blanked)
        assert current < previous
        previous = current


def test_coverage_fraction_on_a_regridded_off_disk_frame():
    """A target grid mostly outside the source footprint must report low coverage."""
    src = np.full((16, 16), 250.0, dtype=np.float32)
    lats = np.linspace(10.0, 0.0, 16)
    lons = np.linspace(70.0, 80.0, 16)
    # Target grid only one quarter overlapped by the source extent.
    grid = TargetGrid(lat_min=0.0, lat_max=20.0, lon_min=70.0, lon_max=90.0,
                      resolution_deg=1.0)
    out = regrid_latlon(src, lats, lons, grid)

    fraction = coverage_fraction(out)
    assert 0.0 < fraction < 0.5, f"expected partial coverage, got {fraction}"


# --- Mercator projection: verified against a real MOSDAC INSAT L1C file's own ground
# truth, after the naive assumption that a "MER" sector ships plain lon/lat degrees
# turned out wrong (the file's X/Y are projected metres, range +/-3.47e6). -----------

@pytest.mark.parametrize("xy,expected_latlon", _INSAT_MER_CORNERS)
def test_mercator_matches_the_real_files_own_stated_corners(xy, expected_latlon):
    """Each corner is the file's OWN attribute, not a value this project computed."""
    proj = _insat_mer_projection()
    easting, northing = xy
    want_lat, want_lon = expected_latlon
    lon, lat = pyproj.Transformer.from_crs(
        "EPSG:4326", proj._crs(), always_xy=True
    ).transform(want_lon, want_lat)
    assert lon == pytest.approx(easting, abs=1.0)
    assert lat == pytest.approx(northing, abs=1.0)


def test_mercator_round_trips_lat_lon_through_xy_and_back():
    proj = _insat_mer_projection()
    tf = pyproj.Transformer.from_crs(proj._crs(), "EPSG:4326", always_xy=True)
    for (easting, northing), (want_lat, want_lon) in _INSAT_MER_CORNERS:
        lon, lat = tf.transform(easting, northing)
        assert lat == pytest.approx(want_lat, abs=1e-3)
        assert lon == pytest.approx(want_lon, abs=1e-3)


def test_mercator_latlon_to_index_places_corners_at_array_edges():
    """The upper-left geographic corner must land at array index (0, 0): x/y are
    stored ascending-in-column, descending-in-row, matching the real file."""
    proj = _insat_mer_projection()
    row, col = proj.latlon_to_index(np.array(45.5), np.array(44.5))
    assert row == pytest.approx(0.0, abs=1.0)
    assert col == pytest.approx(0.0, abs=1.0)

    row2, col2 = proj.latlon_to_index(np.array(-10.0), np.array(110.0))
    assert row2 == pytest.approx(1615.0, abs=1.0)
    assert col2 == pytest.approx(1736.0, abs=1.0)


def test_regrid_mercator_recovers_a_constant_field():
    proj = _insat_mer_projection(w=40, h=40)
    src = np.full((40, 40), 260.0, dtype=np.float32)
    grid = TargetGrid(lat_min=0.0, lat_max=30.0, lon_min=60.0, lon_max=100.0,
                      resolution_deg=1.0)
    out = regrid_mercator(src, proj, grid)
    assert np.isfinite(out).mean() > 0.9
    np.testing.assert_allclose(out[np.isfinite(out)], 260.0, atol=1e-3)


def test_regrid_mercator_leaves_outside_footprint_as_nan():
    proj = _insat_mer_projection(w=40, h=40)
    src = np.full((40, 40), 260.0, dtype=np.float32)
    grid = TargetGrid(lat_min=50.0, lat_max=60.0, lon_min=0.0, lon_max=10.0,
                      resolution_deg=1.0)  # far outside the INSAT MER footprint
    out = regrid_mercator(src, proj, grid)
    assert np.isnan(out).all()
