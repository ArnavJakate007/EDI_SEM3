"""INSAT-3DR / 3DS TIR1 (10.8 um) HDF5 reader (MOSDAC L1B/L1C)."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path

import h5py
import numpy as np

from sattsr.data.radiometry import apply_lut
from sattsr.geo.grid import TargetGrid
from sattsr.geo.resample import MercatorProjection, regrid_latlon, regrid_mercator, regrid_scattered
from sattsr.io.base import BaseReader, Frame

_MONTHS = {
    m: i + 1
    for i, m in enumerate(
        ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
    )
}
_TIME_RE = re.compile(r"_(?P<day>\d{2})(?P<mon>[A-Z]{3})(?P<year>\d{4})_(?P<hhmm>\d{4})")

_COUNT_NAMES = ("IMG_TIR1",)
_LUT_NAMES = ("IMG_TIR1_TEMP",)


class InsatReader(BaseReader):
    """Reads TIR1 counts and converts them through the on-file temperature LUT.

    Geolocation comes in at least three styles, confirmed by actually reading files
    rather than assumed from the product naming:

    * A `Latitude`/`Longitude` dataset pair, 1-D (a simple lon/lat grid) or 2-D
      (per-pixel, curvilinear).
    * `X`/`Y` coordinate arrays with a CF `Projection_Information` group, which the
      "MER" (Mercator) L1C sector product actually uses -- verified on a real
      2024-01-01 file that `X`/`Y` are *projected metres* (range +/-3.47e6), not
      degrees, despite the "MER" suffix inviting the guess that they already are.
      The inverse projection was checked against the file's own stated corner
      lat/lon attributes before being trusted (`tests/geo/test_mercator.py`).
    """

    patterns = ("*.h5", "*.hdf5")

    def __init__(self, sensor: str = "insat3dr") -> None:
        self.sensor = sensor

    def timestamp_of(self, path: Path) -> datetime:
        """Parse `_DDMONYYYY_HHMM` out of the MOSDAC filename."""
        m = _TIME_RE.search(Path(path).name.upper())
        if m is None:
            raise ValueError(f"not a MOSDAC INSAT filename: {Path(path).name}")
        hhmm = m.group("hhmm")
        return datetime(
            int(m.group("year")),
            _MONTHS[m.group("mon")],
            int(m.group("day")),
            int(hhmm[:2]),
            int(hhmm[2:]),
            tzinfo=timezone.utc,
        )

    def read(self, path: Path, grid: TargetGrid) -> Frame:
        """Read TIR1, apply the LUT, and regrid onto `grid`."""
        path = Path(path)
        with h5py.File(path, "r") as f:
            counts = self._first(f, _COUNT_NAMES, path)
            lut = self._first(f, _LUT_NAMES, path)
            has_latlon = "Latitude" in f and "Longitude" in f

            if has_latlon:
                lats = np.asarray(f["Latitude"][:], dtype=np.float64).squeeze()
                lons = np.asarray(f["Longitude"][:], dtype=np.float64).squeeze()
            else:
                proj = self._mercator_projection(f, path)

        bt = apply_lut(counts, lut)
        bt = np.where(np.isfinite(bt) & (bt > 100.0) & (bt < 400.0), bt, np.nan)

        if has_latlon:
            if lats.ndim == 1 and lons.ndim == 1:
                regridded = regrid_latlon(bt, lats, lons, grid)
            else:
                regridded = regrid_scattered(
                    bt, lats, lons, grid, max_distance_deg=max(grid.resolution_deg * 2.0, 0.1)
                )
        else:
            regridded = regrid_mercator(bt, proj, grid)

        return Frame(
            timestamp=self.timestamp_of(path),
            bt=regridded,
            sensor=self.sensor,
            source_path=path,
        )

    @staticmethod
    def _mercator_projection(handle: h5py.File, path: Path) -> MercatorProjection:
        """Build a MercatorProjection from the file's own X/Y and Projection_Information.

        Raises rather than guessing if the expected CF attrs are absent: a silently
        wrong projection would misplace every pixel without any error to notice.
        """
        if "X" not in handle or "Y" not in handle or "Projection_Information" not in handle:
            raise ValueError(
                f"{path.name}: no Latitude/Longitude dataset, and no X/Y + "
                "Projection_Information to build a Mercator projection from"
            )
        attrs = handle["Projection_Information"].attrs
        mapping = attrs.get("grid_mapping_name")
        mapping = mapping.decode() if isinstance(mapping, bytes) else str(mapping)
        if mapping != "mercator":
            raise ValueError(f"{path.name}: unsupported grid_mapping_name {mapping!r}")

        def scalar(name: str) -> float:
            return float(np.asarray(attrs[name]).reshape(-1)[0])

        return MercatorProjection(
            longitude_of_origin=scalar("longitude_of_projection_origin"),
            standard_parallel=scalar("standard_parallel"),
            semi_major_axis=scalar("semi_major_axis"),
            semi_minor_axis=scalar("semi_minor_axis"),
            false_easting=scalar("false_easting"),
            false_northing=scalar("false_northing"),
            x=np.asarray(handle["X"][:], dtype=np.float64).squeeze(),
            y=np.asarray(handle["Y"][:], dtype=np.float64).squeeze(),
        )

    @staticmethod
    def _first(handle: h5py.File, names: tuple[str, ...], path: Path) -> np.ndarray:
        for name in names:
            if name in handle:
                return np.asarray(handle[name][:]).squeeze()
        raise ValueError(f"none of {names} present in {path.name}")
