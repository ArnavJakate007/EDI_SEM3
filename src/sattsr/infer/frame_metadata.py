"""Per-frame metadata for the dashboard's frame inspector.

Everything here is read from the run's own `output.nc`, the same product the
dashboard animates, so the inspector can never describe a different frame than the
one on screen.

The cloud class deliberately never looks at synthetic pixels. `classify_event` is
the report's frame-level classifier (clear / stratiform / convective / cyclonic);
feeding it a model-generated frame would classify the model's guess and then present
that as a property of the scene. So:

  * an observed frame is classified with its nearest observed neighbours, mirroring
    the (t0, truth, t2) triplets the report classifies;
  * a synthetic frame is classified from the two observations that bracket it --
    exactly the pair the model interpolated between -- and the basis says so;
  * with fewer than two observations to work from, the class is withheld rather
    than guessed.
"""

from __future__ import annotations

from collections.abc import Sequence
from pathlib import Path
from typing import Any

import numpy as np

from sattsr.config import NormalizationConfig
from sattsr.eval.events import classify_event

#: An observed frame, classified together with its nearest observed neighbours.
BASIS_OBSERVED = "observed"
#: A synthetic frame, classified from the observations on either side of it.
BASIS_BRACKETING = "bracketing_observations"
#: Fewer than two observations available; no class is reported.
BASIS_INSUFFICIENT = "insufficient_observations"

#: Nominal sub-satellite longitude (degrees east) per sensor, for the map's
#: coverage outline. GOES-19 and Himawari-8 match the values documented in
#: `sattsr.data.normalize`; INSAT-3DR is ISRO's published 74.0 E slot.
SUBSATELLITE_LON: dict[str, float] = {
    "goes19": -75.0,
    "himawari8": 140.7,
    "insat3dr": 74.0,
}

_BT_VAR = "brightness_temperature"


def classification_window(synthetic: Sequence[bool], index: int) -> tuple[list[int], str]:
    """Frame indices to classify frame `index` from, and the basis that implies.

    Never returns a synthetic index: neighbours are the nearest *observed* frames,
    not the adjacent ones, because at factor 4 the adjacent frames are synthetic too.
    """
    if not 0 <= index < len(synthetic):
        raise IndexError(f"frame {index} out of range for {len(synthetic)} frames")

    observed = [k for k, flag in enumerate(synthetic) if not flag]
    before = [k for k in observed if k < index][-1:]
    after = [k for k in observed if k > index][:1]

    if synthetic[index]:
        window, basis = before + after, BASIS_BRACKETING
    else:
        window, basis = before + [index] + after, BASIS_OBSERVED

    # classify_event needs T >= 2; its rotation test compares the first and last.
    if len(window) < 2:
        return [], BASIS_INSUFFICIENT
    return window, basis


def grid_bbox(lat: np.ndarray, lon: np.ndarray) -> list[float]:
    """[min_lon, min_lat, max_lon, max_lat] of the grid's outer cell edges.

    The CF coordinates are cell centres on a regular lat/lon grid, so the footprint
    extends half a cell beyond the outermost centres.
    """
    lat = np.asarray(lat, dtype=np.float64)
    lon = np.asarray(lon, dtype=np.float64)
    half_lat = float(np.median(np.abs(np.diff(lat)))) / 2 if lat.size > 1 else 0.0
    half_lon = float(np.median(np.abs(np.diff(lon)))) / 2 if lon.size > 1 else 0.0
    return [
        round(float(lon.min()) - half_lon, 6),
        round(float(lat.min()) - half_lat, 6),
        round(float(lon.max()) + half_lon, 6),
        round(float(lat.max()) + half_lat, 6),
    ]


def grid_from_nc(nc_path: str | Path) -> TargetGrid:  # noqa: F821
    """Rebuild the target grid from a product's own coordinates.

    Lets anything reading a run (the API included) work out the geometry without
    being handed the sensor config the run was made with.
    """
    import xarray as xr

    from sattsr.geo.grid import TargetGrid

    with xr.open_dataset(nc_path) as ds:
        lat = np.asarray(ds["lat"].values, dtype=np.float64)
        lon = np.asarray(ds["lon"].values, dtype=np.float64)
    bbox = grid_bbox(lat, lon)
    resolution = float(np.median(np.abs(np.diff(lat)))) if lat.size > 1 else 0.0
    return TargetGrid(
        lat_min=bbox[1],
        lat_max=bbox[3],
        lon_min=bbox[0],
        lon_max=bbox[2],
        resolution_deg=resolution,
    )


def frame_metadata(
    nc_path: str | Path,
    index: int,
    *,
    data_range: float | None = None,
) -> dict[str, Any]:
    """Georeferencing, coverage and cloud class for one frame of a run product."""
    import xarray as xr

    if data_range is None:
        data_range = NormalizationConfig().data_range

    with xr.open_dataset(nc_path) as ds:
        n_frames = int(ds.sizes["time"])
        if not 0 <= index < n_frames:
            raise IndexError(f"frame {index} out of range for {n_frames} frames")

        synthetic = [bool(v) for v in np.asarray(ds["synthetic"].values)]
        bt = np.asarray(ds[_BT_VAR].isel(time=index).values, dtype=np.float32)
        bbox = grid_bbox(ds["lat"].values, ds["lon"].values)

        window, basis = classification_window(synthetic, index)
        cloud_class: str | None = None
        if window:
            stack = np.stack(
                [
                    bt
                    if k == index
                    else np.asarray(ds[_BT_VAR].isel(time=k).values, dtype=np.float32)
                    for k in window
                ]
            )
            cloud_class = classify_event(stack, data_range=data_range).value

    total = int(bt.size)
    finite = int(np.isfinite(bt).sum())
    return {
        "index": index,
        "synthetic": synthetic[index],
        "bbox": bbox,
        "coverage_pct": round(100.0 * finite / total, 2) if total else 0.0,
        "nan_count": int(np.isnan(bt).sum()),
        "pixel_count": total,
        "cloud_class": cloud_class,
        "cloud_class_basis": basis,
        "cloud_class_frames": window,
    }
