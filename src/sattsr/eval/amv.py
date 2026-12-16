"""Atmospheric motion vectors: winds derived from frames, and how they compare.

This is the project's actual claim. Image metrics say a synthetic frame *looks*
like the observation; they cannot say whether a forecaster would read the same
weather off it. Winds can: an AMV is what operational centres derive from
consecutive IR frames, and NOAA publishes its own for GOES-19 (ABI-L2-DMW) in the
same open bucket the imagery comes from. So the question becomes "do interpolated
frames yield the winds a real observation would?", answered against an operational
product rather than against PSNR.

Conventions here are the meteorological ones: `u` is eastward and `v` northward in
m/s, and `direction` is the bearing the wind blows *from*, in degrees clockwise
from north -- the same convention the DMW product uses.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np

from sattsr.eval.motion import farneback_flow
from sattsr.geo.grid import TargetGrid

#: Metres per degree of latitude (WGS84 mean); longitude scales by cos(lat).
METRES_PER_DEGREE = 111_320.0

#: Below this brightness temperature a pixel is cloudy enough to track. AMVs follow
#: cloud features; clear-sky pixels have no feature to follow and produce noise.
CLOUD_MAX_K = 270.0

#: Winds faster than this are tracking errors, not air. The strongest jet cores run
#: to ~110 m/s, so anything past 150 sits outside the physical range.
MAX_PLAUSIBLE_SPEED_MS = 150.0


@dataclass(frozen=True)
class AMV:
    """One wind vector at a point."""

    lat: float
    lon: float
    u: float  # eastward, m/s
    v: float  # northward, m/s

    @property
    def speed(self) -> float:
        return float(math.hypot(self.u, self.v))

    @property
    def direction(self) -> float:
        """Bearing the wind comes from, degrees clockwise from north."""
        return float((270.0 - math.degrees(math.atan2(self.v, self.u))) % 360.0)

    def to_dict(self) -> dict[str, float]:
        return {
            "lat": round(self.lat, 4),
            "lon": round(self.lon, 4),
            "u": round(self.u, 3),
            "v": round(self.v, 3),
            "speed": round(self.speed, 3),
            "direction": round(self.direction, 1),
        }


def pixel_flow_to_wind(
    dx: float, dy: float, lat: float, *, resolution_deg: float, dt_seconds: float
) -> tuple[float, float]:
    """Pixel displacement per frame pair to (u, v) in m/s at latitude `lat`.

    Row index increases southward on this grid (latitudes descend), so a positive
    dy is southward motion and the northward component takes the opposite sign.
    """
    if dt_seconds <= 0:
        raise ValueError("dt_seconds must be positive")
    u = dx * resolution_deg * METRES_PER_DEGREE * math.cos(math.radians(lat)) / dt_seconds
    v = -dy * resolution_deg * METRES_PER_DEGREE / dt_seconds
    return float(u), float(v)


def extract_amvs(
    first: np.ndarray,
    second: np.ndarray,
    grid: TargetGrid,
    *,
    dt_seconds: float,
    data_range: float,
    step: int = 32,
    cloud_max_k: float = CLOUD_MAX_K,
) -> list[AMV]:
    """Track cloud motion between two frames and return winds on a coarse grid.

    Vectors are produced only where both frames are cloudy and finite: clear sky
    has no feature to track, and a vector there would be noise presented as data.
    """
    a = np.asarray(first, dtype=np.float32)
    b = np.asarray(second, dtype=np.float32)
    if a.shape != b.shape:
        raise ValueError(f"frame shapes differ: {a.shape} vs {b.shape}")
    if a.shape != grid.shape:
        raise ValueError(f"frames {a.shape} do not match the grid {grid.shape}")

    flow = farneback_flow(a, b, data_range=data_range)  # (H, W, 2), pixels
    lats, lons = grid.lats, grid.lons
    half = step // 2

    out: list[AMV] = []
    for row in range(half, a.shape[0] - half, step):
        for col in range(half, a.shape[1] - half, step):
            window_a = a[row - half : row + half + 1, col - half : col + half + 1]
            window_b = b[row - half : row + half + 1, col - half : col + half + 1]
            if not (np.isfinite(window_a).all() and np.isfinite(window_b).all()):
                continue
            if window_a.mean() > cloud_max_k:  # clear sky: nothing to track
                continue
            dx = float(flow[row, col, 0])
            dy = float(flow[row, col, 1])
            u, v = pixel_flow_to_wind(
                dx,
                dy,
                float(lats[row]),
                resolution_deg=grid.resolution_deg,
                dt_seconds=dt_seconds,
            )
            if math.hypot(u, v) > MAX_PLAUSIBLE_SPEED_MS:
                continue
            out.append(AMV(lat=float(lats[row]), lon=float(lons[col]), u=u, v=v))
    return out


def direction_difference(a: float, b: float) -> float:
    """Smallest angle between two bearings, in degrees (0-180)."""
    return float(abs((a - b + 180.0) % 360.0 - 180.0))


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(h)))


def compare_amvs(
    derived: Sequence[AMV], reference: Sequence[AMV], *, radius_km: float = 50.0
) -> dict[str, Any]:
    """Match derived winds to their nearest reference wind and score the agreement.

    Reported the way the AMV literature reports it: speed bias, mean absolute
    direction error, and vector RMSE (the RMS of the vector difference, which is
    the figure operational validation leads with).
    """
    matches: list[dict[str, float]] = []
    for d in derived:
        best: AMV | None = None
        best_km = radius_km
        for r in reference:
            km = _haversine_km(d.lat, d.lon, r.lat, r.lon)
            if km <= best_km:
                best, best_km = r, km
        if best is None:
            continue
        matches.append(
            {
                "lat": d.lat,
                "lon": d.lon,
                "distance_km": round(best_km, 2),
                "speed_derived": d.speed,
                "speed_reference": best.speed,
                "speed_difference": d.speed - best.speed,
                "direction_difference": direction_difference(d.direction, best.direction),
                "vector_difference": math.hypot(d.u - best.u, d.v - best.v),
            }
        )

    if not matches:
        return {
            "matched": 0,
            "derived": len(derived),
            "reference": len(reference),
            "speed_bias": None,
            "speed_mae": None,
            "direction_mae": None,
            "vector_rmse": None,
            "radius_km": radius_km,
        }

    speed_diff = np.array([m["speed_difference"] for m in matches])
    vector_diff = np.array([m["vector_difference"] for m in matches])
    return {
        "matched": len(matches),
        "derived": len(derived),
        "reference": len(reference),
        "speed_bias": round(float(speed_diff.mean()), 3),
        "speed_mae": round(float(np.abs(speed_diff).mean()), 3),
        "direction_mae": round(float(np.mean([m["direction_difference"] for m in matches])), 2),
        "vector_rmse": round(float(np.sqrt((vector_diff**2).mean())), 3),
        "radius_km": radius_km,
    }


# ------------------------------------------------------- NOAA operational winds


def read_dmw(path: str | Path, grid: TargetGrid | None = None) -> list[AMV]:
    """Read a GOES-R ABI-L2-DMW file into AMVs, keeping only good-quality winds.

    The product stores speed and the direction the wind comes from, per retrieved
    feature, with a DQF flag where 0 means "good quality retrieval". Winds outside
    `grid` are dropped so a comparison covers the same scene as the frames.
    """
    import xarray as xr

    out: list[AMV] = []
    with xr.open_dataset(path) as ds:
        lat = np.asarray(ds["lat"].values, dtype=np.float64).ravel()
        lon = np.asarray(ds["lon"].values, dtype=np.float64).ravel()
        speed = np.asarray(ds["wind_speed"].values, dtype=np.float64).ravel()
        direction = np.asarray(ds["wind_direction"].values, dtype=np.float64).ravel()
        dqf = (
            np.asarray(ds["DQF"].values, dtype=np.float64).ravel()
            if "DQF" in ds
            else np.zeros_like(speed)
        )

    ok = np.isfinite(lat) & np.isfinite(lon) & np.isfinite(speed) & np.isfinite(direction)
    ok &= dqf == 0
    if grid is not None:
        ok &= (lat >= grid.lat_min) & (lat <= grid.lat_max)
        ok &= (lon >= grid.lon_min) & (lon <= grid.lon_max)

    for la, lo, sp, di in zip(lat[ok], lon[ok], speed[ok], direction[ok], strict=True):
        # Direction is where the wind comes from; the vector points the other way.
        rad = math.radians(float(di))
        out.append(
            AMV(
                lat=float(la),
                lon=float(lo),
                u=float(-sp * math.sin(rad)),
                v=float(-sp * math.cos(rad)),
            )
        )
    return out
