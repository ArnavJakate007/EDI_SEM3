"""Export products: one frame as NetCDF, an animation, or a batch as a zip.

Formats are chosen to be royalty-free and to need no extra dependency: NetCDF via
the writer the products already use, WebP animation via Pillow (the GIF encoder is
already a dependency), and a plain zip from the standard library. MP4/H.264 is
deliberately absent -- it carries patent licensing and the usual ffmpeg builds are
GPL, neither of which suits a permissively licensed project.
"""

from __future__ import annotations

import threading
import uuid
import zipfile
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

EXPORT_DIRNAME = "exports"
#: Formats a batch job can produce.
BATCH_FORMATS = ("nc", "png")


def frame_netcdf(run_dir: str | Path, index: int, out_path: str | Path) -> Path:
    """Write a single frame of a run's product as its own CF-1.8 NetCDF file."""
    import xarray as xr

    root = Path(run_dir)
    with xr.open_dataset(root / "output.nc") as ds:
        if not 0 <= index < ds.sizes["time"]:
            raise IndexError(f"frame {index} out of range for {ds.sizes['time']} frames")
        # keep the time dimension: a one-frame series is still a series, and every
        # reader that handles the run handles this without special-casing.
        single = ds.isel(time=slice(index, index + 1)).load()
        single.attrs["comment"] = (
            f"{single.attrs.get('comment', '')} Frame {index} extracted from {root.name}."
        ).strip()
        out = Path(out_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        encoding = {
            name: {"zlib": True, "complevel": 4}
            for name in ("brightness_temperature", "bt_variance")
            if name in single
        }
        single.to_netcdf(out, engine="netcdf4", encoding=encoding)
    return out


def animated_webp(
    png_paths: Sequence[str | Path],
    out_path: str | Path,
    *,
    fps: int = 6,
    labels: Sequence | None = None,
) -> Path:
    """Combine frames into an animated WebP (royalty-free, unlike MP4/H.264).

    With `labels` (one `FrameLabel` per frame) each frame carries its own provenance
    stamp, composited onto an export copy; the source PNGs are untouched.
    """
    from PIL import Image

    from sattsr.viz.frames import stamp_image

    paths = [Path(p) for p in png_paths]
    if not paths:
        raise ValueError("cannot build an animation from zero frames")
    if labels is not None and len(labels) != len(paths):
        raise ValueError("labels must match the frames one to one")
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    images = []
    for i, p in enumerate(paths):
        with Image.open(p) as src:
            images.append(stamp_image(src, labels[i]) if labels is not None else src.convert("RGB"))
    try:
        images[0].save(
            out,
            format="WEBP",
            save_all=True,
            append_images=images[1:],
            duration=max(int(1000 / max(fps, 1)), 20),
            loop=0,
            quality=80,
            method=4,
        )
    finally:
        for image in images:
            image.close()
    return out


# --------------------------------------------------------------------- batch jobs


@dataclass
class ExportJob:
    """A batch export running in the background, and how far along it is."""

    job_id: str
    run_id: str
    fmt: str
    indices: list[int]
    state: str = "queued"  # queued | running | done | failed
    done: int = 0
    path: Path | None = None
    error: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def to_dict(self) -> dict[str, object]:
        return {
            "job_id": self.job_id,
            "run_id": self.run_id,
            "format": self.fmt,
            "state": self.state,
            "done": self.done,
            "total": len(self.indices),
            "created_at": self.created_at.isoformat(),
            "error": self.error,
            "filename": self.path.name if self.path else None,
        }


class ExportRegistry:
    """In-process registry of batch export jobs.

    In process, deliberately: one uvicorn worker serves this dashboard, and a job
    that outlives the server would leave a half-written zip nobody is waiting for.
    Jobs are lost on restart, which the UI reports rather than hides.
    """

    def __init__(self, max_jobs: int = 32) -> None:
        self._jobs: dict[str, ExportJob] = {}
        self._lock = threading.Lock()
        self._max_jobs = max_jobs

    def create(self, run_id: str, fmt: str, indices: Iterable[int]) -> ExportJob:
        if fmt not in BATCH_FORMATS:
            raise ValueError(f"unknown export format {fmt!r}; known: {sorted(BATCH_FORMATS)}")
        job = ExportJob(job_id=uuid.uuid4().hex[:12], run_id=run_id, fmt=fmt, indices=list(indices))
        if not job.indices:
            raise ValueError("an export needs at least one frame")
        with self._lock:
            self._jobs[job.job_id] = job
            for old in sorted(self._jobs.values(), key=lambda j: j.created_at)[: -self._max_jobs]:
                self._jobs.pop(old.job_id, None)
        return job

    def get(self, job_id: str) -> ExportJob | None:
        with self._lock:
            return self._jobs.get(job_id)

    def list(self, run_id: str | None = None) -> list[ExportJob]:
        with self._lock:
            jobs = list(self._jobs.values())
        jobs = [j for j in jobs if run_id is None or j.run_id == run_id]
        return sorted(jobs, key=lambda j: j.created_at, reverse=True)

    @property
    def active(self) -> int:
        """Jobs still queued or running -- the queue depth the monitor reports."""
        with self._lock:
            return sum(1 for j in self._jobs.values() if j.state in {"queued", "running"})


def run_export(job: ExportJob, run_dir: str | Path) -> Path:
    """Build the job's zip, updating its progress as each frame lands."""
    root = Path(run_dir)
    out_dir = root / EXPORT_DIRNAME
    out_dir.mkdir(parents=True, exist_ok=True)
    target = out_dir / f"{job.run_id}-{job.fmt}-{job.job_id}.zip"
    job.state = "running"
    try:
        with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for index in job.indices:
                if job.fmt == "png":
                    png = root / "frames" / f"{index:03d}.png"
                    if png.is_file():
                        zf.write(png, arcname=f"{job.run_id}/frames/{png.name}")
                else:
                    tmp = out_dir / f".{job.job_id}-{index:03d}.nc"
                    try:
                        frame_netcdf(root, index, tmp)
                        zf.write(tmp, arcname=f"{job.run_id}/{job.run_id}-{index:03d}.nc")
                    finally:
                        tmp.unlink(missing_ok=True)
                job.done += 1
        job.path = target
        job.state = "done"
    except Exception as exc:  # surfaced to the UI, not swallowed
        job.state = "failed"
        job.error = f"{type(exc).__name__}: {exc}"
        target.unlink(missing_ok=True)
        raise
    return target
