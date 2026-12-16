"""Wind validation for one run: derive AMVs, compare them with NOAA's own.

Three comparisons are made for each synthetic frame, because only the contrast
between them means anything:

  observed   winds tracked across the observed pair the model was given (no
             interpolation: the cadence a forecaster has without this project)
  model      winds tracked from the first observation to the synthetic frame
  truth      the same, using the held-out observation instead of the synthetic
             frame -- the best any interpolation could do

A derived wind is slower than the operational product in all three cases: this
tracker works on a regridded 4 km field and makes no height assignment, where the
operational algorithm tracks native resolution and assigns a pressure level. That
offset is common to all three, which is why they are reported together and the
comparison between them is what carries the result.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from sattsr.eval.amv import AMV, compare_amvs, extract_amvs, read_dmw
from sattsr.geo.grid import TargetGrid

AMV_DIRNAME = "amv"
#: Operational full-disk DMW granules are hourly; anything further off in time is a
#: different weather situation, not a comparison.
MAX_REFERENCE_AGE_MINUTES = 40.0

#: Reference winds sent to the browser. A full-disk granule holds thousands inside
#: this scene; the comparison uses every one, the map draws an even sample.
MAX_REFERENCE_VECTORS = 1200


@dataclass(frozen=True)
class WindSet:
    """Winds derived one way, and how they score against the reference."""

    label: str
    winds: list[AMV]
    comparison: dict[str, Any]

    def to_dict(self, *, include_vectors: bool = True) -> dict[str, Any]:
        return {
            "label": self.label,
            "count": len(self.winds),
            "mean_speed": round(float(np.mean([w.speed for w in self.winds])), 3)
            if self.winds
            else None,
            "comparison": self.comparison,
            **({"winds": [w.to_dict() for w in self.winds]} if include_vectors else {}),
        }


def _sample(winds: list[AMV], limit: int) -> list[AMV]:
    """An even spread of at most `limit` vectors, never a prefix of one corner."""
    if len(winds) <= limit:
        return winds
    stride = len(winds) / limit
    return [winds[int(i * stride)] for i in range(limit)]


def nearest_dmw(dmw_dir: str | Path, when: datetime) -> Path | None:
    """The operational granule closest in time to `when`, if one is close enough."""
    best: tuple[float, Path] | None = None
    for path in sorted(Path(dmw_dir).glob("*DMW*.nc")):
        stamp = path.name.split("_s")[-1][:13] if "_s" in path.name else ""
        if len(stamp) != 13 or not stamp.isdigit():
            continue
        start = datetime.strptime(stamp[:11], "%Y%j%H%M").replace(tzinfo=when.tzinfo)
        minutes = abs((start - when).total_seconds()) / 60.0
        if minutes <= MAX_REFERENCE_AGE_MINUTES and (best is None or minutes < best[0]):
            best = (minutes, path)
    return best[1] if best else None


def amv_report(
    run_dir: str | Path,
    index: int,
    grid: TargetGrid,
    *,
    dmw_dir: str | Path,
    data_range: float,
    step: int = 32,
) -> dict[str, Any]:
    """Derive winds for synthetic frame `index` and score them against NOAA's."""
    import xarray as xr

    root = Path(run_dir)
    with xr.open_dataset(root / "output.nc") as ds:
        if not 0 <= index < ds.sizes["time"]:
            raise IndexError(f"frame {index} out of range")
        if not int(ds["synthetic"].values[index]):
            raise ValueError("winds are compared for synthetic frames; this one is observed")
        times = list(pd.to_datetime(ds["time"].values).tz_localize("UTC").to_pydatetime())
        synthetic = [bool(v) for v in ds["synthetic"].values]
        left = max(k for k in range(index) if not synthetic[k])
        right = min(k for k in range(index + 1, len(synthetic)) if not synthetic[k])
        frame_left = np.asarray(
            ds["brightness_temperature"].isel(time=left).values, dtype=np.float32
        )
        frame_right = np.asarray(
            ds["brightness_temperature"].isel(time=right).values, dtype=np.float32
        )
        frame_mid = np.asarray(
            ds["brightness_temperature"].isel(time=index).values, dtype=np.float32
        )

    dt_pair = (times[right] - times[left]).total_seconds()
    dt_mid = (times[index] - times[left]).total_seconds()

    reference_path = nearest_dmw(dmw_dir, times[index])
    reference = read_dmw(reference_path, grid) if reference_path else []

    sets = [
        WindSet(
            "observed",
            extract_amvs(
                frame_left, frame_right, grid, dt_seconds=dt_pair, data_range=data_range, step=step
            ),
            {},
        ),
        WindSet(
            "model",
            extract_amvs(
                frame_left, frame_mid, grid, dt_seconds=dt_mid, data_range=data_range, step=step
            ),
            {},
        ),
    ]

    truth_path = root / "validation.nc"
    if truth_path.is_file():
        with xr.open_dataset(truth_path) as vs:
            if int(vs["has_truth"].values[index]):
                truth = np.asarray(vs["truth"].isel(time=index).values, dtype=np.float32)
                sets.append(
                    WindSet(
                        "truth",
                        extract_amvs(
                            frame_left,
                            truth,
                            grid,
                            dt_seconds=dt_mid,
                            data_range=data_range,
                            step=step,
                        ),
                        {},
                    )
                )

    scored = [WindSet(s.label, s.winds, compare_amvs(s.winds, reference)) for s in sets]
    return {
        "index": index,
        "timestamp": times[index].isoformat(),
        "bracket": [left, right],
        "step_px": step,
        "reference": {
            "source": reference_path.name if reference_path else None,
            "product": "GOES-19 ABI-L2-DMWF C14 (NOAA operational)",
            "count": len(reference),
            # Scored against all of them; only an even sample is drawn.
            "winds": [w.to_dict() for w in _sample(reference, MAX_REFERENCE_VECTORS)],
            "note": None
            if reference_path
            else (
                "no operational granule within "
                f"{MAX_REFERENCE_AGE_MINUTES:.0f} minutes; run scripts/fetch_dmw.py"
            ),
        },
        "sets": [s.to_dict() for s in scored],
    }


def cached_amv_report(
    run_dir: str | Path,
    index: int,
    grid: TargetGrid,
    *,
    dmw_dir: str | Path,
    data_range: float,
) -> dict[str, Any]:
    """`amv_report`, memoised on disk: tracking a 875x1125 pair is seconds of work."""
    root = Path(run_dir)
    cache = root / AMV_DIRNAME / f"{index:03d}.json"
    if cache.is_file():
        return json.loads(cache.read_text(encoding="utf-8"))
    report = amv_report(root, index, grid, dmw_dir=dmw_dir, data_range=data_range)
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(report), encoding="utf-8")
    return report
