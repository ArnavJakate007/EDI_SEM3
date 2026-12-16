"""One-minute GOES-19 mesoscale Channel 13, fetched into a training cache.

The 10-minute full-disk archive cannot teach the interpolator's time input: a 20-minute
span holds exactly one interior frame, so every target sits at t = 0.5 (measured: two
distinct values of t across 2,287 triplets). One-minute mesoscale (ABI-L1b-RadM) holds
nineteen legitimate interior targets per 20-minute span, and at 365 KB per granule it
is about 22x cheaper per frame than the full-disk cache.

A mesoscale archive needs three things the full-disk path never did, and the throwaway
G4 fetcher that built the first nine days had none of them:

**Sector moves.** NOAA repositions M1 and M2 to follow weather. Frames are stored on a
fixed lat-lon box, so a move changes coverage rather than geography -- but a triplet
straddling a move pairs two different coverage masks, and a coverage edge that shifts
between frames reads as motion to any flow estimator. Each day therefore keeps only its
longest run of granules whose sector footprint is unchanged.

**Exact box placement.** G4 centred each box with `atan(y * (H + R) / R)`, which is
wrong by 0.5 to 11 degrees -- 4.2 degrees at 40N 75W, the full half-width of the box --
and is the likely reason two of its nine days are 40% empty. Here the footprint centre
is inverted through the *same* pyproj CRS the forward regridding uses, which round-trips
to ~1e-13 degrees.

**One box per day directory.** The triplet builder knows nothing about geography; two
boxes in one day directory would let it pair frames of different places. A day
directory that already exists is never written into, and a day is assembled in a
`.partial` directory that `scan_cache` cannot parse, then renamed into place whole.
"""

from __future__ import annotations

import json
import re
import shutil
import time
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import numpy as np
import pyproj
import xarray as xr

from sattsr.geo.grid import TargetGrid
from sattsr.geo.resample import GeosProjection

BUCKET = "noaa-goes19"
PRODUCT = "ABI-L1b-RadM"
#: Half-width of the stored box. With RES_DEG this gives 210 x 210 pixels, the shape of
#: every frame already in `cache/goes19_1min`, so new days and old train together.
HALF_SPAN_DEG = 4.2
#: Matches the 10-minute archive's grid, so a pixel spans the same ground in both and
#: displacements are on the same scale.
RES_DEG = 0.04
BOX_SHAPE = (210, 210)
#: Mesoscale granules arrive every 60 s; a wider gap means at least one is missing.
MAX_GAP_S = 90.0

_KEY_RE = re.compile(r"OR_ABI-L1b-RadM(?P<sector>[12])-M(?P<mode>\d)C13_G19_s(?P<stamp>\d{14})_")


def parse_key(key: str) -> tuple[int, datetime] | None:
    """(sector, scan start) for a C13 mesoscale granule key, else None.

    Strict on purpose: matching "C1" would accept C10-C16, and matching "RadM" without
    the sector digit would interleave M1 and M2 -- two places 30 s apart -- into one
    series.
    """
    m = _KEY_RE.search(Path(key).name)
    if m is None:
        return None
    s = m.group("stamp")
    base = datetime(int(s[0:4]), 1, 1, tzinfo=UTC)
    stamp = base + timedelta(
        days=int(s[4:7]) - 1, hours=int(s[7:9]), minutes=int(s[9:11]), seconds=int(s[11:13])
    )
    return int(m.group("sector")), stamp


def hour_listing(day: date, hour: int, sector: int) -> tuple[str, str]:
    """(directory, key prefix) listing one sector's C13 granules for one hour.

    The prefix is applied server-side: a bare hour directory holds 1,920 objects
    (16 channels x 2 sectors x 60 minutes), the prefix returns the 60 that are wanted.
    """
    doy = day.timetuple().tm_yday
    return (
        f"{BUCKET}/{PRODUCT}/{day.year}/{doy:03d}/{hour:02d}/",
        f"OR_ABI-L1b-RadM{sector}-M6C13_G19",
    )


@dataclass(frozen=True)
class Footprint:
    """A sector's extent in fixed-grid scan angle. It changes exactly when the sector
    is repositioned, so comparing footprints detects moves without any geography."""

    x0: float
    x1: float
    y0: float
    y1: float
    #: Half a pixel, in radians: the coordinate arrays are scaled integers, so an
    #: unmoved sector reproduces them exactly and any real move is many pixels.
    tol: float

    def same_as(self, other: Footprint) -> bool:
        tol = min(self.tol, other.tol)
        return all(
            abs(a - b) <= tol
            for a, b in (
                (self.x0, other.x0),
                (self.x1, other.x1),
                (self.y0, other.y0),
                (self.y1, other.y1),
            )
        )


def footprint_of(proj: GeosProjection) -> Footprint:
    x, y = np.asarray(proj.x, float), np.asarray(proj.y, float)
    step = min(abs(float(x[1] - x[0])), abs(float(y[1] - y[0])))
    return Footprint(float(x[0]), float(x[-1]), float(y[0]), float(y[-1]), tol=0.5 * step)


def stable_runs(
    stamps: Sequence[datetime], footprints: Sequence[Footprint], *, max_gap_s: float = MAX_GAP_S
) -> list[list[int]]:
    """Maximal runs of consecutive granules with no gap and no sector move.

    Each new granule is compared with its *predecessor*, never with the first frame of
    the run kept so far: comparing against the last kept frame is the bug that made
    the G4 fetcher discard everything after the first missing granule (89 of 120
    frames on one day).
    """
    if len(stamps) != len(footprints):
        raise ValueError(f"{len(stamps)} stamps vs {len(footprints)} footprints")
    if not stamps:
        return []
    order = sorted(range(len(stamps)), key=lambda i: stamps[i])
    runs: list[list[int]] = [[order[0]]]
    for prev, cur in zip(order, order[1:], strict=False):
        gap = (stamps[cur] - stamps[prev]).total_seconds()
        if gap <= max_gap_s and footprints[cur].same_as(footprints[prev]):
            runs[-1].append(cur)
        else:
            runs.append([cur])
    return runs


def classify_breaks(
    runs: Sequence[list[int]], stamps: Sequence[datetime], *, max_gap_s: float = MAX_GAP_S
) -> list[dict]:
    """What ended each run: a time `gap` (missing granules) or a sector `move`.

    Recorded so an archive's coverage can be explained from its sidecars instead of
    inferred: the pilot split 2025-05-13 into runs of 240, 149 and 91 with all 480
    granules present, which implies two moves, but nothing on disk said so.
    """
    out = []
    for prev, nxt in zip(runs, runs[1:], strict=False):
        a, b = stamps[prev[-1]], stamps[nxt[0]]
        gap = (b - a).total_seconds()
        out.append(
            {
                "at": b.isoformat(),
                "kind": "gap" if gap > max_gap_s else "move",
                "seconds": round(gap, 1),
            }
        )
    return out


def longest(runs: Sequence[list[int]]) -> list[int]:
    """The longest run; the earliest of equal-length runs, so the choice is stable."""
    return max(runs, key=len, default=[])


def angle_to_latlon(proj: GeosProjection, sy: np.ndarray, sx: np.ndarray):
    """Exact inverse of `GeosProjection.latlon_to_angle`.

    Built from the projection's own CRS rather than a second definition of it, so the
    inverse cannot drift from the forward transform the regridding uses.
    """
    tf = pyproj.Transformer.from_crs(proj._crs(), "EPSG:4326", always_xy=True)
    lon, lat = tf.transform(
        np.asarray(sx, float) * proj.satellite_height, np.asarray(sy, float) * proj.satellite_height
    )
    return np.asarray(lat, float), np.asarray(lon, float)


def sector_centre(proj: GeosProjection) -> tuple[float, float]:
    """(lat, lon) of the middle of a granule's footprint."""
    x, y = np.asarray(proj.x, float), np.asarray(proj.y, float)
    lat, lon = angle_to_latlon(proj, np.array((y[0] + y[-1]) / 2), np.array((x[0] + x[-1]) / 2))
    lat_f, lon_f = float(lat), float(lon)
    if not (np.isfinite(lat_f) and np.isfinite(lon_f)):
        raise ValueError("sector centre does not project onto the Earth")
    return lat_f, lon_f


def box_around(lat: float, lon: float) -> TargetGrid:
    grid = TargetGrid(
        lat_min=lat - HALF_SPAN_DEG,
        lat_max=lat + HALF_SPAN_DEG,
        lon_min=lon - HALF_SPAN_DEG,
        lon_max=lon + HALF_SPAN_DEG,
        resolution_deg=RES_DEG,
    )
    if grid.shape != BOX_SHAPE:
        raise ValueError(f"box came out {grid.shape}, expected {BOX_SHAPE}")
    return grid


def iso_week(day: date) -> tuple[int, int]:
    y, w, _ = day.isocalendar()
    return int(y), int(w)


def free_weeks(start: date, end: date, taken: Iterable[tuple[int, int]]) -> list[tuple[int, int]]:
    """Every ISO week between `start` and `end` that no existing archive touches.

    Excluding weeks rather than days is the leakage rule: two days of one week usually
    sit under the same synoptic system, so a mesoscale day in a week whose full-disk
    frames are a *test* week would let a model trained on it be scored on weather it
    has effectively seen.
    """
    blocked = set(taken)
    weeks: list[tuple[int, int]] = []
    d = start
    while d <= end:
        wk = iso_week(d)
        if wk not in blocked and (not weeks or weeks[-1] != wk):
            weeks.append(wk)
        d += timedelta(days=1)
    return weeks


#: Minimum calendar separation between picked days. One-per-ISO-week is not enough on
#: its own: a Sunday and the following Monday sit in different weeks and under the same
#: weather system, so they would be near-duplicates that a week-blocked split could
#: send to different sides. The first plan this module produced did exactly that, twice.
MIN_GAP_DAYS = 5


def pick_days(
    weeks: Sequence[tuple[int, int]],
    n: int,
    *,
    start: date,
    end: date,
    min_gap_days: int = MIN_GAP_DAYS,
) -> list[date]:
    """`n` days, one per week, spread evenly across `weeks`, inside [start, end].

    The weekday rotates with the index so no single weekday dominates, subject to the
    pick sitting at least `min_gap_days` after the previous one. The choice depends only
    on the calendar -- never on the weather -- unlike G4, which kept the coldest days on
    purpose because it was studying convection. A week in which no day satisfies the
    gap is skipped, so the result can be shorter than `n`.
    """
    if n <= 0 or not weeks:
        return []
    n = min(n, len(weeks))
    if n == 1:
        idx = [0]
    else:
        idx = sorted({round(i * (len(weeks) - 1) / (n - 1)) for i in range(n)})
    days: list[date] = []
    for k, i in enumerate(idx):
        year, week = weeks[i]
        monday = date.fromisocalendar(year, week, 1)
        for offset in range(7):
            d = monday + timedelta(days=(k + offset) % 7)
            if not (start <= d <= end):
                continue
            if days and (d - days[-1]).days < min_gap_days:
                continue
            days.append(d)
            break
    return days


#: Eight-hour UTC windows, rotated so the archive spans the whole diurnal cycle.
#: Channel 13 is infrared and sees nocturnal convection as well as daytime.
WINDOWS = ((0, 8), (8, 16), (16, 24))


def hour_window(index: int) -> tuple[int, int]:
    return WINDOWS[index % len(WINDOWS)]


def read_projection(path: Path) -> GeosProjection:
    """The fixed-grid projection of one granule, without reading its radiances."""
    with xr.open_dataset(path, engine="netcdf4", mask_and_scale=True) as ds:
        a = ds["goes_imager_projection"].attrs
        return GeosProjection(
            satellite_height=float(a["perspective_point_height"]),
            longitude_of_origin=float(a["longitude_of_projection_origin"]),
            semi_major_axis=float(a["semi_major_axis"]),
            semi_minor_axis=float(a["semi_minor_axis"]),
            sweep_axis=str(a.get("sweep_angle_axis", "x")),
            x=np.asarray(ds["x"].values, dtype=np.float64),
            y=np.asarray(ds["y"].values, dtype=np.float64),
        )


def _retry(fn, *args, attempts: int = 4, **kwargs):
    for i in range(attempts):
        try:
            return fn(*args, **kwargs)
        except FileNotFoundError:
            raise
        except Exception:
            if i == attempts - 1:
                raise
            time.sleep(2.0 * (i + 1))
    return None


def list_keys(fs, day: date, hours: range, sector: int) -> dict[str, int]:
    """Every C13 key for one sector over `hours` -> its size in bytes, in scan order.

    Sizes come from the same listing call, at no extra cost, and are what lets a
    resumed download tell a complete granule from one cut off mid-write.
    """

    def one(hour: int) -> dict[str, int]:
        directory, prefix = hour_listing(day, hour, sector)
        try:
            found = _retry(fs.find, directory, prefix=prefix, detail=True)
        except FileNotFoundError:
            return {}
        return {
            k: int(info["size"])
            for k, info in found.items()
            if (p := parse_key(k)) is not None and p[0] == sector
        }

    with ThreadPoolExecutor(max_workers=8) as ex:
        merged: dict[str, int] = {}
        for chunk in ex.map(one, hours):
            merged.update(chunk)
    return {k: merged[k] for k in sorted(merged, key=lambda k: parse_key(k)[1])}


def download(
    fs, keys: dict[str, int], raw_dir: Path, *, workers: int = 16, attempts: int = 4
) -> list[Path]:
    """Fetch each key unless a complete local copy exists; return paths in key order.

    A local file counts as complete only when its size equals the listed size. A
    process killed mid-transfer leaves a non-empty, truncated file, and trusting any
    non-empty file -- this function's first version -- would feed it to the reader on
    resume. Transfers land in `<name>.part` and are renamed only once whole; a short
    transfer is retried as a whole, and never lands under the final name.
    """
    raw_dir.mkdir(parents=True, exist_ok=True)

    def transfer(key: str, size: int, local: Path) -> None:
        part = local.with_name(local.name + ".part")
        fs.get(key, str(part))
        got = part.stat().st_size
        if got != size:
            part.unlink(missing_ok=True)
            raise OSError(f"{local.name}: got {got} bytes, listing says {size}")
        part.replace(local)

    def get(item: tuple[str, int]) -> Path:
        key, size = item
        local = raw_dir / Path(key).name
        if not (local.exists() and local.stat().st_size == size):
            _retry(transfer, key, size, local, attempts=attempts)
        return local

    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(get, keys.items()))


def fetch_day(
    fs,
    day: date,
    *,
    hours: range,
    sectors: Sequence[int],
    cache_root: Path,
    raw_root: Path,
    reader,
    min_frames: int = 120,
    keep_raw: bool = False,
) -> dict:
    """Fetch one day's longest stable run into `<cache_root>/<YYYYMMDD>/`.

    Returns a record of what happened, including when nothing was written, so a
    skipped day is reported rather than silently missing.
    """
    tag = day.strftime("%Y%m%d")
    record: dict = {
        "day": day.isoformat(),
        "hours": [hours.start, hours.stop],
        "status": None,
        "attempts": [],
    }
    final = Path(cache_root) / tag
    if final.exists():
        record["status"] = "skipped: day directory already exists"
        return record

    for sector in sectors:
        attempt: dict = {"sector": sector}
        record["attempts"].append(attempt)
        keys = list_keys(fs, day, hours, sector)
        attempt["granules_listed"] = len(keys)
        if len(keys) < min_frames:
            attempt["result"] = f"too few granules ({len(keys)} < {min_frames})"
            continue

        raw_dir = Path(raw_root) / f"{tag}_M{sector}"
        try:
            paths = download(fs, keys, raw_dir)
            projs = [read_projection(p) for p in paths]
            stamps = [reader.timestamp_of(p) for p in paths]
            runs = stable_runs(stamps, [footprint_of(p) for p in projs])
            best = longest(runs)
            attempt["runs"] = sorted((len(r) for r in runs), reverse=True)
            attempt["moves_or_gaps"] = len(runs) - 1
            attempt["breaks"] = classify_breaks(runs, stamps)
            if len(best) < min_frames:
                attempt["result"] = f"longest stable run {len(best)} < {min_frames}"
                continue

            lat, lon = sector_centre(projs[best[0]])
            grid = box_around(lat, lon)
            partial = Path(cache_root) / f"{tag}.partial"
            if partial.exists():
                shutil.rmtree(partial)
            partial.mkdir(parents=True)
            finite: list[float] = []
            for i in best:
                frame = reader.read(paths[i], grid)
                bt = np.asarray(frame.bt, dtype=np.float32)
                if bt.shape != BOX_SHAPE:
                    raise ValueError(f"{paths[i].name}: frame {bt.shape} != {BOX_SHAPE}")
                np.save(partial / f"{stamps[i].strftime('%H%M%S')}.npy", bt)
                finite.append(float(np.isfinite(bt).mean()))

            record.update(
                {
                    "status": "ok",
                    "sector": sector,
                    "frames": len(best),
                    "first": stamps[best[0]].isoformat(),
                    "last": stamps[best[-1]].isoformat(),
                    "centre_lat": round(lat, 4),
                    "centre_lon": round(lon, 4),
                    "box": {
                        "lat_min": grid.lat_min,
                        "lat_max": grid.lat_max,
                        "lon_min": grid.lon_min,
                        "lon_max": grid.lon_max,
                        "resolution_deg": RES_DEG,
                        "shape": list(BOX_SHAPE),
                    },
                    "finite_min": round(min(finite), 4),
                    "finite_mean": round(float(np.mean(finite)), 4),
                }
            )
            (partial / "segment.json").write_text(json.dumps(record, indent=1), encoding="utf-8")
            partial.rename(final)
            attempt["result"] = "ok"
            return record
        finally:
            if not keep_raw and raw_dir.exists():
                shutil.rmtree(raw_dir, ignore_errors=True)

    record["status"] = "skipped: no sector produced a long enough stable run"
    return record
