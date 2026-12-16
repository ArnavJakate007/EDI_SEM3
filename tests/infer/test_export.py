"""Per-frame NetCDF, animated WebP and batch export jobs."""

from __future__ import annotations

import zipfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest
import xarray as xr

from sattsr.geo.grid import TargetGrid
from sattsr.infer.export import (
    BATCH_FORMATS,
    ExportRegistry,
    animated_webp,
    frame_netcdf,
    run_export,
)
from sattsr.io.base import Frame
from sattsr.io.writer import write_frames_nc
from sattsr.viz.frames import render_run_frames

T0 = datetime(2025, 1, 5, tzinfo=UTC)
GRID = TargetGrid(lat_min=10.0, lat_max=14.0, lon_min=70.0, lon_max=74.0, resolution_deg=0.5)


@pytest.fixture
def run_dir(tmp_path) -> Path:
    frames = [
        Frame(
            T0 + timedelta(minutes=10 * i),
            np.full(GRID.shape, 250.0 + i, dtype=np.float32),
            "goes19",
            Path("x.nc"),
        )
        for i in range(4)
    ]
    root = tmp_path / "run"
    root.mkdir()
    write_frames_nc(
        root / "output.nc",
        frames,
        GRID,
        synthetic=[False, True, False, True],
        model_version="t",
        variance=np.stack(
            [np.full(GRID.shape, 0.25 * (i + 1), dtype=np.float32) for i in range(4)]
        ),
    )
    render_run_frames(root)
    return root


# --------------------------------------------------------------- one frame as .nc


def test_a_single_frame_round_trips_to_the_same_values(run_dir):
    out = frame_netcdf(run_dir, 2, run_dir / "exports" / "f2.nc")
    with xr.open_dataset(out) as one, xr.open_dataset(run_dir / "output.nc") as whole:
        assert one.sizes["time"] == 1
        np.testing.assert_array_equal(
            one["brightness_temperature"].values[0],
            whole["brightness_temperature"].isel(time=2).values,
        )
        assert one["synthetic"].values[0] == whole["synthetic"].values[2]
        assert "bt_variance" in one, "an exported frame keeps its uncertainty"
        assert one.attrs["Conventions"] == "CF-1.8"
        assert "Frame 2" in one.attrs["comment"]


def test_exporting_a_frame_that_does_not_exist_raises(run_dir):
    with pytest.raises(IndexError):
        frame_netcdf(run_dir, 99, run_dir / "exports" / "nope.nc")


# ----------------------------------------------------------------------- animation


def test_animated_webp_is_written(run_dir):
    pngs = sorted((run_dir / "frames").glob("*.png"))
    out = animated_webp(pngs, run_dir / "animations" / "interpolated.webp", fps=4)
    assert out.is_file()
    assert out.read_bytes()[:4] == b"RIFF" and out.read_bytes()[8:12] == b"WEBP"


def test_an_animation_needs_frames(run_dir):
    with pytest.raises(ValueError):
        animated_webp([], run_dir / "animations" / "empty.webp")


# --------------------------------------------------------------------- batch jobs


def test_a_batch_job_zips_every_requested_frame(run_dir):
    registry = ExportRegistry()
    job = registry.create("run", "nc", [0, 1, 2])
    path = run_export(job, run_dir)

    assert job.state == "done" and job.done == 3
    with zipfile.ZipFile(path) as zf:
        names = sorted(zf.namelist())
    assert names == ["run/run-000.nc", "run/run-001.nc", "run/run-002.nc"]
    assert not list((run_dir / "exports").glob(".*")), "temporary slices are cleaned up"


def test_a_png_batch_takes_the_rendered_frames(run_dir):
    registry = ExportRegistry()
    job = registry.create("run", "png", [1, 3])
    with zipfile.ZipFile(run_export(job, run_dir)) as zf:
        assert sorted(zf.namelist()) == ["run/frames/001.png", "run/frames/003.png"]


def test_job_progress_is_visible_while_it_runs(run_dir):
    registry = ExportRegistry()
    job = registry.create("run", "nc", [0, 1])
    assert job.to_dict() == {
        **job.to_dict(),
        "state": "queued",
        "done": 0,
        "total": 2,
    }
    run_export(job, run_dir)
    assert job.to_dict()["state"] == "done"
    assert job.to_dict()["filename"].endswith(".zip")


def test_a_failing_job_reports_why_and_leaves_no_zip(tmp_path):
    registry = ExportRegistry()
    job = registry.create("run", "nc", [0])
    empty = tmp_path / "empty"
    empty.mkdir()
    with pytest.raises(FileNotFoundError):
        run_export(job, empty)
    assert job.state == "failed" and job.error
    assert not list((empty / "exports").glob("*.zip"))


def test_unknown_formats_and_empty_ranges_are_refused():
    registry = ExportRegistry()
    assert set(BATCH_FORMATS) == {"nc", "png"}
    with pytest.raises(ValueError):
        registry.create("run", "mp4", [0])
    with pytest.raises(ValueError):
        registry.create("run", "nc", [])


def test_the_registry_reports_its_queue_depth(run_dir):
    registry = ExportRegistry()
    first = registry.create("run", "nc", [0])
    registry.create("run", "png", [1])
    assert registry.active == 2
    run_export(first, run_dir)
    assert registry.active == 1
    assert [j.job_id for j in registry.list("run")] == [j.job_id for j in registry.list()]
    assert registry.list("other") == []


def test_old_jobs_are_forgotten_so_the_registry_cannot_grow_without_bound():
    registry = ExportRegistry(max_jobs=3)
    jobs = [registry.create("run", "nc", [0]) for _ in range(5)]
    assert registry.get(jobs[0].job_id) is None
    assert registry.get(jobs[-1].job_id) is not None
    assert len(registry.list()) == 3
