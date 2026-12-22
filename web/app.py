"""FastAPI service backing the comparison dashboard."""

from __future__ import annotations

import gzip
import json
import re
import time
from functools import lru_cache
from pathlib import Path

import numpy as np
from fastapi import BackgroundTasks, Body, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from sattsr import __version__
from sattsr.config import NormalizationConfig
from sattsr.eval.amv_run import cached_amv_report
from sattsr.infer.export import (
    BATCH_FORMATS,
    EXPORT_DIRNAME,
    ExportRegistry,
    animated_webp,
    frame_netcdf,
    run_export,
)
from sattsr.infer.frame_metadata import SUBSATELLITE_LON, frame_metadata, grid_from_nc
from sattsr.infer.pipeline import read_manifest
from sattsr.infer.validation import REFERENCE_KINDS, VALIDATION_JSON, VALIDATION_NC
from sattsr.monitor import RequestStats, gpu_status, host_status, ingest_status, recent_scans
from sattsr.viz.frames import FrameLabel, make_animation

RUN_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
ANIMATION_KINDS = frozenset({"original", "interpolated"})
#: Raw fields a frame can be fetched as: the model output, its predicted variance,
#: or a holdout reference.
FIELD_KINDS = frozenset({"model", "variance", *REFERENCE_KINDS})


#: Charts written beside the report by eval.plots.write_category_charts.
CHART_NAMES = ("category_margin", "category_metric")


def _safe_run_dir(runs_dir: Path, run_id: str) -> Path:
    """Resolve a run directory, refusing anything that escapes `runs_dir`."""
    if not RUN_ID_RE.match(run_id) or run_id in {".", ".."}:
        raise HTTPException(status_code=400, detail="invalid run id")
    root = runs_dir.resolve()
    candidate = (root / run_id).resolve()
    if root not in candidate.parents and candidate != root:
        raise HTTPException(status_code=400, detail="invalid run id")
    if not candidate.is_dir():
        raise HTTPException(status_code=404, detail=f"no such run: {run_id}")
    return candidate


@lru_cache(maxsize=512)
def _cached_frame_metadata(nc_path: str, mtime_ns: int, index: int) -> dict[str, object]:
    del mtime_ns  # part of the cache key only
    return frame_metadata(nc_path, index)


def _read_field(run_dir: Path, manifest_nc: str, index: int, kind: str) -> np.ndarray:
    """One frame of one field as float32 Kelvin, NaN where missing."""
    import xarray as xr

    if kind == "model":
        path, var = run_dir / manifest_nc, "brightness_temperature"
    elif kind == "variance":
        path, var = run_dir / manifest_nc, "bt_variance"
    else:
        path, var = run_dir / VALIDATION_NC, kind
    if not path.is_file():
        raise HTTPException(status_code=404, detail="this run has no holdout validation data")
    with xr.open_dataset(path) as ds:
        if not 0 <= index < ds.sizes["time"]:
            raise HTTPException(status_code=404, detail="no such frame")
        if var not in ds:
            raise HTTPException(
                status_code=404,
                detail="this run has no predicted variance; it was made by a model "
                "without a variance head",
            )
        # The has_truth gate belongs to the holdout references only; variance lives
        # in the product itself and has no truth flag.
        if kind in REFERENCE_KINDS and not int(ds["has_truth"].values[index]):
            raise HTTPException(status_code=404, detail="no ground truth for this frame")
        return np.ascontiguousarray(ds[var].isel(time=index).values, dtype="<f4")


def _event_summary(event: dict | None) -> dict[str, object] | None:
    """What the run list says about a run's named event: enough to label it."""
    if not event:
        return None
    return {"kind": event.get("kind"), "name": event.get("name"), "season": event.get("season")}


def _require_file(path: Path, message: str) -> Path:
    if not path.is_file():
        raise HTTPException(status_code=404, detail=message)
    return path


def _animation_inputs(run_dir: Path, run_id: str, kind: str) -> tuple[list[Path], list[FrameLabel]]:
    """Rendered frame PNGs and their per-frame provenance labels for an animation."""
    manifest = read_manifest(run_dir)
    entries = [f for f in manifest.frames if kind == "interpolated" or not f["synthetic"]]
    pairs = [
        (
            run_dir / "frames" / f"{f['index']:03d}.png",
            FrameLabel(run_id, str(f["timestamp"]), bool(f["synthetic"])),
        )
        for f in entries
    ]
    pairs = [(p, lab) for p, lab in pairs if p.is_file()]
    if not pairs:
        raise HTTPException(status_code=404, detail="no rendered frames; run sattsr render")
    return [p for p, _ in pairs], [lab for _, lab in pairs]


def create_app(
    runs_dir: str | Path,
    *,
    static_dir: Path | None = None,
    cache_dir: str | Path = "cache",
    dmw_dir: str | Path = "data/dmw/goes19",
) -> FastAPI:
    """Build the API over a directory of inference runs.

    `cache_dir` is the preprocessing cache the monitor reads ingest status from, and
    `dmw_dir` holds NOAA's operational winds the derived winds are judged against.
    """
    runs_root = Path(runs_dir)
    cache_root = Path(cache_dir)
    dmw_root = Path(dmw_dir)
    static_root = Path(static_dir) if static_dir else Path(__file__).parent / "static"

    app = FastAPI(title="sattsr dashboard", version=__version__)
    exports = ExportRegistry()
    app.state.exports = exports
    stats = RequestStats()
    app.state.stats = stats

    @app.middleware("http")
    async def _record_stats(request: Request, call_next):
        """Measure every API request, so the monitor reports facts, not guesses."""
        started = time.perf_counter()
        failed = False
        try:
            response = await call_next(request)
        except Exception:
            failed = True
            raise
        else:
            failed = response.status_code >= 500
            return response
        finally:
            if request.url.path.startswith("/api/"):
                stats.record(time.perf_counter() - started, failed=failed)

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok", "version": __version__}

    @app.get("/api/runs")
    def list_runs() -> list[dict[str, object]]:
        if not runs_root.is_dir():
            return []
        summaries: list[dict[str, object]] = []
        for entry in sorted(runs_root.iterdir()):
            if not (entry / "manifest.json").is_file():
                continue
            manifest = read_manifest(entry)
            summaries.append(
                {
                    "run_id": manifest.run_id,
                    "sensor": manifest.sensor,
                    "created_at": manifest.created_at.isoformat(),
                    "factor": manifest.factor,
                    "n_original": manifest.n_original,
                    "n_synthetic": manifest.n_synthetic,
                    "input_cadence_minutes": manifest.input_cadence_minutes,
                    "output_cadence_minutes": manifest.output_cadence_minutes,
                    "has_report": (entry / "report.json").is_file(),
                    "has_charts": (entry / "category_margin.svg").is_file(),
                    "has_validation": (entry / VALIDATION_JSON).is_file(),
                    "has_variance": bool(getattr(manifest, "has_variance", False)),
                    "event": _event_summary(manifest.event),
                }
            )
        summaries.sort(key=lambda s: str(s["created_at"]), reverse=True)
        return summaries

    @app.get("/api/runs/{run_id}")
    def run_detail(run_id: str) -> dict[str, object]:
        run_dir = _safe_run_dir(runs_root, run_id)
        _require_file(run_dir / "manifest.json", "run has no manifest")
        return read_manifest(run_dir).to_dict()

    @app.get("/api/runs/{run_id}/frames/{index}.png")
    def frame_png(run_id: str, index: int) -> FileResponse:
        run_dir = _safe_run_dir(runs_root, run_id)
        if index < 0:
            raise HTTPException(status_code=404, detail="no such frame")
        path = _require_file(run_dir / "frames" / f"{index:03d}.png", "no such frame")
        return FileResponse(path, media_type="image/png")

    @app.get("/api/runs/{run_id}/frames/{index}/metadata")
    def frame_meta(run_id: str, index: int) -> dict[str, object]:
        run_dir = _safe_run_dir(runs_root, run_id)
        _require_file(run_dir / "manifest.json", "run has no manifest")
        manifest = read_manifest(run_dir)
        if not 0 <= index < len(manifest.frames):
            raise HTTPException(status_code=404, detail="no such frame")
        nc = _require_file(run_dir / manifest.output_nc, "no NetCDF product for this run")

        # Classification can run optical flow, so cache per file version: a re-run
        # that rewrites output.nc changes mtime and invalidates the entry.
        meta = dict(_cached_frame_metadata(str(nc), nc.stat().st_mtime_ns, index))
        meta["run_id"] = manifest.run_id
        meta["sensor"] = manifest.sensor
        meta["timestamp"] = manifest.frames[index]["timestamp"]
        meta["subsatellite_lon"] = SUBSATELLITE_LON.get(manifest.sensor)
        return meta

    @app.get("/api/runs/{run_id}/frames/{index}/amv")
    def frame_amv(run_id: str, index: int) -> JSONResponse:
        """Winds derived for this synthetic frame, against NOAA's operational winds.

        Tracking a full-resolution pair takes seconds, so each frame's report is
        memoised beside the run after the first request.
        """
        run_dir = _safe_run_dir(runs_root, run_id)
        nc = _require_file(run_dir / read_manifest(run_dir).output_nc, "no NetCDF product")
        try:
            report = cached_amv_report(
                run_dir,
                index,
                grid_from_nc(nc),
                dmw_dir=dmw_root,
                data_range=NormalizationConfig().data_range,
            )
        except IndexError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return JSONResponse(report)

    @app.get("/api/runs/{run_id}/frames/{index}/field/{kind}")
    def frame_field(run_id: str, index: int, kind: str, request: Request) -> Response:
        """Raw float32 little-endian Kelvin, row-major, NaN = no data.

        Served as numbers rather than a coloured PNG so the dashboard can read exact
        values (pixel inspector) and colour-map errors itself. Gzipped when the
        client accepts it: a 875x1125 frame is ~3.9 MB raw.
        """
        if kind not in FIELD_KINDS:
            raise HTTPException(status_code=404, detail=f"unknown field: {kind}")
        run_dir = _safe_run_dir(runs_root, run_id)
        manifest = read_manifest(run_dir)
        field = _read_field(run_dir, manifest.output_nc, index, kind)
        body = field.tobytes()
        headers = {
            "X-Field-Shape": f"{field.shape[0]},{field.shape[1]}",
            "X-Field-Units": "K",
            "Cache-Control": "private, max-age=3600",
            "Access-Control-Expose-Headers": "X-Field-Shape, X-Field-Units",
        }
        if "gzip" in request.headers.get("accept-encoding", ""):
            body = gzip.compress(body, compresslevel=1)
            headers["Content-Encoding"] = "gzip"
        return Response(body, media_type="application/octet-stream", headers=headers)

    @app.get("/api/runs/{run_id}/frames/{index}/{kind}.png")
    def reference_png(run_id: str, index: int, kind: str) -> FileResponse:
        if kind not in REFERENCE_KINDS:
            raise HTTPException(status_code=404, detail=f"unknown reference: {kind}")
        run_dir = _safe_run_dir(runs_root, run_id)
        if index < 0:
            raise HTTPException(status_code=404, detail="no such frame")
        path = _require_file(
            run_dir / f"frames_{kind}" / f"{index:03d}.png", "no rendered reference for this frame"
        )
        return FileResponse(path, media_type="image/png")

    @app.get("/api/runs/{run_id}/validation")
    def validation(run_id: str) -> JSONResponse:
        run_dir = _safe_run_dir(runs_root, run_id)
        path = _require_file(
            run_dir / VALIDATION_JSON, "not a holdout run; re-run infer with --holdout"
        )
        return JSONResponse(json.loads(path.read_text(encoding="utf-8")))

    @app.get("/api/runs/{run_id}/animations/{kind}.gif")
    def animation(run_id: str, kind: str) -> FileResponse:
        if kind not in ANIMATION_KINDS:
            raise HTTPException(status_code=404, detail=f"unknown animation: {kind}")
        run_dir = _safe_run_dir(runs_root, run_id)
        # Only a provenance-stamped animation is ever served: the plain GIF that
        # `sattsr render` writes carries no per-frame observed/synthetic marking.
        out = run_dir / "animations" / f"{kind}.stamped.gif"
        if not out.is_file():
            pngs, labels = _animation_inputs(run_dir, run_id, kind)
            make_animation(pngs, out, labels=labels)
        return FileResponse(out, media_type="image/gif")

    @app.get("/api/runs/{run_id}/report")
    def report(run_id: str) -> JSONResponse:
        run_dir = _safe_run_dir(runs_root, run_id)
        path = _require_file(run_dir / "report.json", "no report for this run")
        return JSONResponse(json.loads(path.read_text(encoding="utf-8")))

    @app.get("/api/runs/{run_id}/head-to-head")
    def head_to_head(run_id: str) -> JSONResponse:
        """The model-vs-Farneback verdict per event category.

        Served separately from the full report because it is the one thing the
        dashboard needs to show prominently, and the report carries a per-sample
        array that can run to thousands of entries.
        """
        run_dir = _safe_run_dir(runs_root, run_id)
        path = _require_file(run_dir / "report.json", "no report for this run")
        report = json.loads(path.read_text(encoding="utf-8"))
        verdict = report.get("head_to_head")
        if verdict is not None and "head_to_head_by_metric" in report:
            # The verdict is metric-dependent -- the model can lose on PSNR while
            # winning on FSIM -- so serve every metric, not just the default.
            verdict = dict(verdict)
            verdict["by_metric"] = report["head_to_head_by_metric"]
        if verdict is None:
            raise HTTPException(
                status_code=404,
                detail="this report predates the head-to-head breakdown; re-run evaluate",
            )
        return JSONResponse(verdict)

    @app.get("/api/runs/{run_id}/charts/{name}.svg")
    def chart(run_id: str, name: str) -> FileResponse:
        if name not in CHART_NAMES:
            raise HTTPException(status_code=404, detail=f"unknown chart: {name}")
        run_dir = _safe_run_dir(runs_root, run_id)
        path = _require_file(run_dir / f"{name}.svg", "chart not generated")
        return FileResponse(path, media_type="image/svg+xml")

    @app.get("/api/ingest/status")
    def ingest() -> dict[str, object]:
        """What preprocessing has actually cached, per sensor."""
        sensors = ingest_status(cache_root)
        return {
            "cache_dir": str(cache_root),
            "exists": cache_root.is_dir(),
            "sensors": sensors,
            "recent": recent_scans(cache_root),
        }

    @app.get("/api/health/model")
    def model_health() -> dict[str, object]:
        """Live service health: request stats, export queue, GPU and host."""
        payload: dict[str, object] = {
            "version": __version__,
            "queue_depth": exports.active,
            "gpu": gpu_status(),
            **stats.snapshot(),
        }
        try:
            payload["host"] = host_status(runs_root)
        except Exception as exc:  # psutil missing or denied
            payload["host"] = {"error": f"{type(exc).__name__}: {exc}"}
        return payload

    @app.get("/api/runs/{run_id}/frames/{index}/download.nc")
    def frame_download(run_id: str, index: int) -> FileResponse:
        """One frame as its own NetCDF, sliced from the run's product."""
        run_dir = _safe_run_dir(runs_root, run_id)
        _require_file(run_dir / "output.nc", "no NetCDF product for this run")
        out = run_dir / EXPORT_DIRNAME / f"{run_id}-{index:03d}.nc"
        if not out.is_file():
            try:
                frame_netcdf(run_dir, index, out)
            except IndexError as exc:
                raise HTTPException(status_code=404, detail=str(exc)) from exc
        return FileResponse(out, media_type="application/x-netcdf", filename=out.name)

    @app.get("/api/runs/{run_id}/animations/{kind}.webp")
    def animation_webp(run_id: str, kind: str) -> FileResponse:
        """Animated WebP: royalty-free, unlike MP4/H.264, and built on demand."""
        if kind not in ANIMATION_KINDS:
            raise HTTPException(status_code=404, detail=f"unknown animation: {kind}")
        run_dir = _safe_run_dir(runs_root, run_id)
        # `.stamped.` keeps any older, unstamped cached WebP from ever being served.
        out = run_dir / "animations" / f"{kind}.stamped.webp"
        if not out.is_file():
            pngs, labels = _animation_inputs(run_dir, run_id, kind)
            animated_webp(pngs, out, labels=labels)
        return FileResponse(out, media_type="image/webp")

    @app.post("/api/runs/{run_id}/exports")
    def start_export(
        run_id: str,
        background: BackgroundTasks,
        payload: dict = Body(default_factory=dict),
    ) -> dict[str, object]:
        """Queue a batch export of a frame range. Returns the job to poll."""
        run_dir = _safe_run_dir(runs_root, run_id)
        manifest = read_manifest(run_dir)
        count = len(manifest.frames)
        fmt = str(payload.get("format", "nc"))
        if fmt not in BATCH_FORMATS:
            raise HTTPException(status_code=400, detail=f"unknown format: {fmt}")
        start = max(0, int(payload.get("start", 0)))
        end = min(count - 1, int(payload.get("end", count - 1)))
        if start > end:
            raise HTTPException(status_code=400, detail="start is after end")

        try:
            job = exports.create(manifest.run_id, fmt, range(start, end + 1))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        background.add_task(run_export, job, run_dir)
        return job.to_dict()

    @app.get("/api/exports")
    def list_exports(run_id: str | None = None) -> list[dict[str, object]]:
        return [job.to_dict() for job in exports.list(run_id)]

    @app.get("/api/exports/{job_id}")
    def export_status(job_id: str) -> dict[str, object]:
        job = exports.get(job_id)
        if job is None:
            raise HTTPException(
                status_code=404, detail="no such export job (jobs reset on restart)"
            )
        return job.to_dict()

    @app.get("/api/exports/{job_id}/download")
    def export_download(job_id: str) -> FileResponse:
        job = exports.get(job_id)
        if job is None:
            raise HTTPException(status_code=404, detail="no such export job")
        if job.state != "done" or job.path is None:
            raise HTTPException(status_code=409, detail=f"export is {job.state}")
        return FileResponse(job.path, media_type="application/zip", filename=job.path.name)

    @app.get("/api/runs/{run_id}/download")
    def download(run_id: str) -> FileResponse:
        run_dir = _safe_run_dir(runs_root, run_id)
        path = _require_file(run_dir / "output.nc", "no NetCDF product for this run")
        return FileResponse(path, media_type="application/x-netcdf", filename=f"{run_id}.nc")

    # Mounted last on purpose: FastAPI matches routes in order, so mounting "/" first
    # would swallow every /api/... request.
    if static_root.is_dir():
        app.mount("/", StaticFiles(directory=static_root, html=True), name="static")

    return app


# Module-level instance so `uvicorn web.app:app` works with default paths.
# Override SATTSR_RUNS_DIR to point at a different runs directory.
import os as _os
app = create_app(_os.getenv("SATTSR_RUNS_DIR", "runs"))
