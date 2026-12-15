"""The mesoscale fetcher's guarantees, checked without the network.

Each test pins one way a one-minute archive silently goes wrong: interleaved sectors,
a sector move inside a run, a box placed off its sector, a second box written into a
day directory, a half-written day visible to training, or frames written to a nested
path the rest of the pipeline does not expect.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from sattsr.data.index import cache_path_for, scan_cache, timestamp_from_cache_path
from sattsr.data.index import FrameRef
from sattsr.geo.resample import GeosProjection
from sattsr.io import mesoscale as ms
from sattsr.io.base import Frame

H, LON0, A, B = 35786023.0, -75.0, 6378137.0, 6356752.31414
PIXEL = 56e-6          # C13 mesoscale pixel, radians (2 km at nadir)


def _proj_at(lat: float, lon: float, n: int = 500) -> GeosProjection:
    """A mesoscale-shaped projection whose footprint is centred on (lat, lon)."""
    base = GeosProjection(H, LON0, A, B, "x", x=np.zeros(2), y=np.zeros(2))
    sy, sx = base.latlon_to_angle(np.array(lat), np.array(lon))
    offsets = (np.arange(n) - (n - 1) / 2) * PIXEL
    return GeosProjection(H, LON0, A, B, "x",
                          x=float(sx) + offsets, y=float(sy) - offsets)


def _key(sector: int, stamp: datetime, channel: str = "C13", product: str = "RadM") -> str:
    doy = stamp.timetuple().tm_yday
    s = f"{stamp.year}{doy:03d}{stamp:%H%M%S}0"
    sect = f"{product}{sector}" if product == "RadM" else product
    return (f"noaa-goes19/ABI-L1b-{product}/{stamp.year}/{doy:03d}/{stamp:%H}/"
            f"OR_ABI-L1b-{sect}-M6{channel}_G19_s{s}_e{s}_c{s}.nc")


T0 = datetime(2026, 3, 4, 12, 0, 28, tzinfo=timezone.utc)


# --- key parsing ------------------------------------------------------------------

def test_parse_key_reads_sector_and_scan_start():
    assert ms.parse_key(_key(1, T0)) == (1, T0)
    assert ms.parse_key(_key(2, T0)) == (2, T0)


def test_parse_key_converts_day_of_year_correctly():
    """Day 001 is 1 January, not 2 January."""
    jan1 = datetime(2026, 1, 1, 0, 0, 30, tzinfo=timezone.utc)
    assert ms.parse_key(_key(1, jan1))[1] == jan1


@pytest.mark.parametrize("channel", ["C14", "C10", "C16", "C01"])
def test_parse_key_rejects_other_channels(channel):
    """Matching on 'C1' would have accepted C10-C16."""
    assert ms.parse_key(_key(1, T0, channel=channel)) is None


@pytest.mark.parametrize("product", ["RadF", "RadC"])
def test_parse_key_rejects_full_disk_and_conus(product):
    assert ms.parse_key(_key(1, T0, product=product)) is None


def test_hour_listing_prefix_names_one_sector_and_c13():
    directory, prefix = ms.hour_listing(date(2026, 1, 5), 7, 2)
    assert directory == "noaa-goes19/ABI-L1b-RadM/2026/005/07/"
    assert prefix == "OR_ABI-L1b-RadM2-M6C13_G19"


# --- sector moves and gaps ----------------------------------------------------------

def _series(n: int, *, move_at: int | None = None, drop: tuple[int, ...] = ()):
    stamps, fps = [], []
    here, there = ms.footprint_of(_proj_at(35, -95)), ms.footprint_of(_proj_at(30, -85))
    for i in range(n):
        if i in drop:
            continue
        stamps.append(T0 + timedelta(minutes=i))
        fps.append(there if move_at is not None and i >= move_at else here)
    return stamps, fps


def test_an_unmoved_sector_is_one_run():
    stamps, fps = _series(60)
    assert [len(r) for r in ms.stable_runs(stamps, fps)] == [60]


def test_a_sector_move_splits_the_run():
    stamps, fps = _series(60, move_at=25)
    assert [len(r) for r in ms.stable_runs(stamps, fps)] == [25, 35]


def test_a_missing_granule_splits_once_and_loses_nothing_else():
    """The G4 bug compared each frame with the last KEPT frame, so one gap discarded
    every later frame. Comparing with the predecessor keeps both sides."""
    stamps, fps = _series(120, drop=(31,))
    runs = ms.stable_runs(stamps, fps)
    assert [len(r) for r in runs] == [31, 88]
    assert sum(len(r) for r in runs) == 119


def test_one_minute_jitter_is_not_a_gap():
    stamps = [T0 + timedelta(seconds=s) for s in (0, 63, 120, 183, 241)]
    fps = [ms.footprint_of(_proj_at(35, -95))] * len(stamps)
    assert len(ms.stable_runs(stamps, fps)) == 1


def test_runs_are_built_in_time_order_whatever_the_input_order():
    stamps, fps = _series(10, move_at=6)
    order = [9, 2, 5, 0, 7, 1, 8, 3, 6, 4]
    runs = ms.stable_runs([stamps[i] for i in order], [fps[i] for i in order])
    times = [[[stamps[i] for i in order][j] for j in r] for r in runs]
    assert all(t == sorted(t) for t in times)
    assert [len(r) for r in runs] == [6, 4]


def test_breaks_are_classified_as_moves_or_gaps():
    """A move keeps the one-minute rhythm; a gap breaks it."""
    stamps, fps = _series(60, move_at=20, drop=(40,))
    runs = ms.stable_runs(stamps, fps)
    kinds = [b["kind"] for b in ms.classify_breaks(runs, stamps)]
    assert kinds == ["move", "gap"]


def test_longest_prefers_the_earliest_of_equal_runs():
    assert ms.longest([[0, 1], [2, 3], [4]]) == [0, 1]
    assert ms.longest([]) == []


def test_footprint_tolerance_is_half_a_pixel():
    a = ms.footprint_of(_proj_at(35, -95))
    nudged = ms.Footprint(a.x0 + 0.4 * PIXEL, a.x1, a.y0, a.y1, a.tol)
    moved = ms.Footprint(a.x0 + 3 * PIXEL, a.x1, a.y0, a.y1, a.tol)
    assert a.same_as(nudged)
    assert not a.same_as(moved)


# --- exact box placement ------------------------------------------------------------

@pytest.mark.parametrize("lat,lon", [(25, -80), (35, -95), (45, -100), (40, -75),
                                     (15, -95), (50, -90), (-10, -60)])
def test_the_inverse_round_trips_the_forward_projection(lat, lon):
    proj = _proj_at(lat, lon)
    sy, sx = proj.latlon_to_angle(np.array(lat), np.array(lon))
    rlat, rlon = ms.angle_to_latlon(proj, sy, sx)
    assert abs(float(rlat) - lat) < 1e-9 and abs(float(rlon) - lon) < 1e-9


@pytest.mark.parametrize("lat,lon", [(35, -95), (45, -100), (40, -75), (50, -90)])
def test_sector_centre_lands_on_the_sector(lat, lon):
    """Where the G4 approximation was off by 3-11 degrees, this is off by < 0.01."""
    clat, clon = ms.sector_centre(_proj_at(lat, lon))
    assert abs(clat - lat) < 0.01 and abs(clon - lon) < 0.01


@pytest.mark.parametrize("lat,lon", [(35.0, -95.0), (12.34, -61.07), (47.99, -101.11),
                                     (0.01, -75.0), (-20.5, -50.25)])
def test_every_box_has_the_existing_cache_shape(lat, lon):
    assert ms.box_around(lat, lon).shape == (210, 210)


# --- day and window selection ---------------------------------------------------------

def test_free_weeks_never_returns_a_taken_week():
    taken = {(2025, 20), (2025, 21), (2025, 30)}
    weeks = ms.free_weeks(date(2025, 5, 1), date(2025, 8, 31), taken)
    assert not set(weeks) & taken
    assert len(weeks) == len(set(weeks)), "a week was listed twice"
    assert weeks == sorted(weeks)


def test_pick_days_gives_distinct_weeks_inside_the_range():
    weeks = ms.free_weeks(date(2025, 4, 7), date(2026, 10, 21), set())
    days = ms.pick_days(weeks, 40, start=date(2025, 4, 7), end=date(2026, 10, 21))
    assert len(days) == 40
    assert len({ms.iso_week(d) for d in days}) == 40
    assert all(date(2025, 4, 7) <= d <= date(2026, 10, 21) for d in days)


def test_pick_days_spreads_across_the_whole_range():
    """Evenness tested directly as bounded gaps, plus every season present.

    Distinct calendar months is the wrong proxy over a 19-month range: April 2025
    and April 2026 are one "month" to that count and two samples to a model.
    """
    weeks = ms.free_weeks(date(2025, 4, 7), date(2026, 10, 21), set())
    days = ms.pick_days(weeks, 12, start=date(2025, 4, 7), end=date(2026, 10, 21))
    assert days[0] < date(2025, 5, 1) and days[-1] > date(2026, 9, 1)
    ideal = (len(weeks) - 1) / (len(days) - 1) * 7          # days between picks
    gaps = [(b - a).days for a, b in zip(days, days[1:])]
    assert max(gaps) <= ideal + 7, f"gaps {gaps} vs ideal {ideal:.0f}"
    seasons = {(d.month % 12) // 3 for d in days}            # DJF, MAM, JJA, SON
    assert seasons == {0, 1, 2, 3}


def test_pick_days_is_deterministic():
    weeks = ms.free_weeks(date(2025, 4, 7), date(2026, 10, 21), set())
    a = ms.pick_days(weeks, 20, start=date(2025, 4, 7), end=date(2026, 10, 21))
    b = ms.pick_days(weeks, 20, start=date(2025, 4, 7), end=date(2026, 10, 21))
    assert a == b


def test_consecutive_free_weeks_never_yield_adjacent_days():
    """One-per-week is not separation: Sunday and the next Monday are one day apart.

    The first real plan picked 2026-02-01 and 2026-02-02 exactly this way.
    """
    weeks = ms.free_weeks(date(2026, 1, 26), date(2026, 3, 31), set())   # all consecutive
    days = ms.pick_days(weeks, len(weeks), start=date(2026, 1, 26), end=date(2026, 3, 31))
    gaps = [(b - a).days for a, b in zip(days, days[1:])]
    assert min(gaps) >= ms.MIN_GAP_DAYS, gaps
    assert len({ms.iso_week(d) for d in days}) == len(days)


def test_pick_days_rotates_the_weekday():
    weeks = ms.free_weeks(date(2025, 4, 7), date(2026, 10, 21), set())
    days = ms.pick_days(weeks, 21, start=date(2025, 4, 7), end=date(2026, 10, 21))
    assert len({d.weekday() for d in days}) == 7


def test_hour_windows_cover_the_whole_day():
    covered = {h for i in range(3) for h in range(*ms.hour_window(i))}
    assert covered == set(range(24))


# --- cache layout ----------------------------------------------------------------------

def test_frames_use_the_flat_layout_of_the_existing_one_minute_cache(tmp_path):
    """`cache_path_for` would nest a `goes19/` directory under `cache/goes19_1min`,
    because the root's name is not the sensor's. The fetcher must not use it."""
    root = tmp_path / "goes19_1min"
    stamp = datetime(2026, 3, 4, 12, 0, 28, tzinfo=timezone.utc)
    nested = cache_path_for(root, FrameRef(stamp, Path("x.nc"), "goes19"))
    assert nested.parent.parent.name == "goes19", "precondition: cache_path_for nests"

    flat = root / "20260304" / "120028.npy"
    flat.parent.mkdir(parents=True)
    np.save(flat, np.zeros((210, 210), np.float32))
    assert timestamp_from_cache_path(flat) == stamp
    assert [r.path for r in scan_cache(root, "goes19")] == [flat]


def test_a_partial_day_is_invisible_to_training(tmp_path):
    root = tmp_path / "goes19_1min"
    part = root / "20260304.partial"
    part.mkdir(parents=True)
    np.save(part / "120028.npy", np.zeros((210, 210), np.float32))
    assert scan_cache(root, "goes19") == []


def test_an_existing_day_directory_is_never_written_into(tmp_path):
    root = tmp_path / "goes19_1min"
    (root / "20260304").mkdir(parents=True)
    rec = ms.fetch_day(object(), date(2026, 3, 4), hours=range(0, 8), sectors=(1, 2),
                       cache_root=root, raw_root=tmp_path / "raw", reader=None)
    assert rec["status"] == "skipped: day directory already exists"
    assert list((root / "20260304").iterdir()) == []


# --- end to end, with the network replaced --------------------------------------------

class _FakeFS:
    """The two s3fs calls the fetcher makes. `size` is what the listing reports;
    `served` is what a transfer actually delivers, so a short transfer can be faked."""

    def __init__(self, keys_by_sector, size: int = 7, served: int | None = None):
        self.keys = keys_by_sector
        self.size = size
        self.served = size if served is None else served
        self.gets = 0

    def find(self, directory, prefix, detail=False):
        sector = int(prefix.split("RadM")[1][0])
        hour = directory.rstrip("/").split("/")[-1]
        hits = [k for k in self.keys.get(sector, []) if f"/{hour}/" in k]
        return {k: {"size": self.size} for k in hits} if detail else hits

    def get(self, key, local):
        self.gets += 1
        Path(local).write_bytes(b"x" * self.served)


class _FakeReader:
    """Stands in for Goes19Reader: timestamps from the name, a constant frame."""

    def timestamp_of(self, path):
        return ms.parse_key(Path(path).name)[1]

    def read(self, path, grid):
        return Frame(self.timestamp_of(path), np.full(grid.shape, 250.0, np.float32),
                     "goes19", Path(path))


def test_a_truncated_granule_left_by_a_kill_is_downloaded_again(tmp_path):
    """The pilot was killed mid-transfer; resuming must not trust what it left."""
    fs, key = _FakeFS({}, size=10), _key(1, T0)
    raw = tmp_path / "raw"
    raw.mkdir()
    (raw / Path(key).name).write_bytes(b"xxx")
    [path] = ms.download(fs, {key: 10}, raw)
    assert path.stat().st_size == 10
    assert fs.gets == 1


def test_a_complete_granule_is_not_downloaded_again(tmp_path):
    fs, key = _FakeFS({}, size=10), _key(1, T0)
    raw = tmp_path / "raw"
    raw.mkdir()
    (raw / Path(key).name).write_bytes(b"y" * 10)
    ms.download(fs, {key: 10}, raw)
    assert fs.gets == 0


def test_a_short_transfer_never_lands_under_the_final_name(tmp_path):
    fs, key = _FakeFS({}, size=10, served=4), _key(1, T0)
    raw = tmp_path / "raw"
    with pytest.raises(OSError, match="listing says 10"):
        ms.download(fs, {key: 10}, raw, attempts=1)
    assert not (raw / Path(key).name).exists()
    assert not list(raw.glob("*.part"))


def test_a_short_transfer_is_retried_as_a_whole(tmp_path):
    class Flaky(_FakeFS):
        def get(self, key, local):
            self.gets += 1
            Path(local).write_bytes(b"x" * (4 if self.gets == 1 else 10))

    fs, key = Flaky({}, size=10), _key(1, T0)
    [path] = ms.download(fs, {key: 10}, tmp_path / "raw", attempts=2)
    assert path.stat().st_size == 10 and fs.gets == 2


def test_fetch_day_keeps_only_the_longest_stable_run(tmp_path, monkeypatch):
    """Sector 1 moves at minute 150 of 240: only the longer, post-move piece is kept,
    in one day directory, with a sidecar, no partial directory and no raw files."""
    day = date(2026, 3, 4)
    start = datetime(2026, 3, 4, 0, 0, 28, tzinfo=timezone.utc)
    keys = [_key(1, start + timedelta(minutes=i)) for i in range(240)]
    move_from = {Path(k).name for k in keys[90:]}

    def fake_projection(path):
        return _proj_at(30, -85) if Path(path).name in move_from else _proj_at(35, -95)

    monkeypatch.setattr(ms, "read_projection", fake_projection)
    root, raw = tmp_path / "goes19_1min", tmp_path / "raw"
    rec = ms.fetch_day(_FakeFS({1: keys}), day, hours=range(0, 8), sectors=(1,),
                       cache_root=root, raw_root=raw, reader=_FakeReader(),
                       min_frames=60)

    assert rec["status"] == "ok", rec
    assert rec["frames"] == 150
    assert rec["attempts"][0]["runs"] == [150, 90]
    assert [b["kind"] for b in rec["attempts"][0]["breaks"]] == ["move"]
    assert abs(rec["centre_lat"] - 30) < 0.01 and abs(rec["centre_lon"] + 85) < 0.01
    frames = sorted((root / "20260304").glob("*.npy"))
    assert len(frames) == 150
    assert frames[0].name == "013028.npy"           # 00:00:28 + 90 min
    assert (root / "20260304" / "segment.json").exists()
    assert not (root / "20260304.partial").exists()
    assert not raw.exists() or not any(raw.rglob("*"))
    assert len(scan_cache(root, "goes19")) == 150


def test_fetch_day_falls_back_to_the_other_sector(tmp_path, monkeypatch):
    day = date(2026, 3, 4)
    start = datetime(2026, 3, 4, 0, 0, 28, tzinfo=timezone.utc)
    short = [_key(1, start + timedelta(minutes=i)) for i in range(30)]
    full = [_key(2, start + timedelta(minutes=i, seconds=30)) for i in range(200)]
    monkeypatch.setattr(ms, "read_projection", lambda p: _proj_at(35, -95))
    rec = ms.fetch_day(_FakeFS({1: short, 2: full}), day, hours=range(0, 8), sectors=(1, 2),
                       cache_root=tmp_path / "c", raw_root=tmp_path / "r",
                       reader=_FakeReader(), min_frames=120)
    assert rec["status"] == "ok" and rec["sector"] == 2
    assert rec["attempts"][0]["result"].startswith("too few granules")


def test_fetch_day_reports_a_day_it_could_not_use(tmp_path, monkeypatch):
    monkeypatch.setattr(ms, "read_projection", lambda p: _proj_at(35, -95))
    rec = ms.fetch_day(_FakeFS({}), date(2026, 3, 4), hours=range(0, 8), sectors=(1, 2),
                       cache_root=tmp_path / "c", raw_root=tmp_path / "r",
                       reader=_FakeReader())
    assert rec["status"].startswith("skipped")
    assert not (tmp_path / "c" / "20260304").exists()
