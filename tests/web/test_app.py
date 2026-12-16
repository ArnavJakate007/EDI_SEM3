from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient

from sattsr.geo.grid import TargetGrid
from sattsr.infer.pipeline import RunManifest, write_manifest
from sattsr.io.base import Frame
from sattsr.io.writer import write_frames_nc
from sattsr.viz.frames import render_run_animations, render_run_frames
from web.app import create_app

STATIC = Path(__file__).resolve().parents[2] / "web" / "static"


def _build_run(root: Path, run_id: str, *, n: int = 5, with_report: bool = True) -> Path:
    grid = TargetGrid(lat_min=10.0, lat_max=14.0, lon_min=70.0, lon_max=74.0, resolution_deg=0.5)
    t0 = datetime(2026, 9, 4, 6, 0, tzinfo=UTC)
    frames, flags = [], []
    for i in range(n):
        frames.append(
            Frame(
                t0 + timedelta(minutes=15 * i),
                np.full(grid.shape, 245.0 + i, dtype=np.float32),
                "insat3dr",
                Path("x.h5"),
            )
        )
        flags.append(i % 2 == 1)

    run_dir = root / run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    write_frames_nc(run_dir / "output.nc", frames, grid, synthetic=flags, model_version="t")
    render_run_frames(run_dir)
    render_run_animations(run_dir, fps=4)

    write_manifest(
        run_dir,
        RunManifest(
            run_id=run_id,
            sensor="insat3dr",
            created_at=t0,
            input_cadence_minutes=30.0,
            output_cadence_minutes=15.0,
            factor=2,
            n_original=sum(1 for f in flags if not f),
            n_synthetic=sum(flags),
            output_nc="output.nc",
            frames=[
                {"index": i, "timestamp": f.timestamp.isoformat(), "synthetic": bool(s)}
                for i, (f, s) in enumerate(zip(frames, flags))
            ],
            checkpoint="best.pt",
            model_version="0.1.0",
        ),
    )
    if with_report:
        (run_dir / "report.json").write_text(
            json.dumps(
                {"run_id": run_id, "summary": {"overall": {"model": {"psnr": 31.0}}}, "samples": []}
            ),
            encoding="utf-8",
        )
    return run_dir


@pytest.fixture
def client(tmp_path) -> TestClient:
    runs = tmp_path / "runs"
    _build_run(runs, "insat-demo")
    _build_run(runs, "goes-demo", with_report=False)
    return TestClient(create_app(runs))


# --------------------------------------------------------------------------- api


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_runs_listing_summarises_every_run(client):
    payload = client.get("/api/runs").json()
    assert {r["run_id"] for r in payload} == {"insat-demo", "goes-demo"}
    demo = next(r for r in payload if r["run_id"] == "insat-demo")
    assert demo["n_original"] == 3
    assert demo["n_synthetic"] == 2
    assert demo["has_report"] is True
    assert next(r for r in payload if r["run_id"] == "goes-demo")["has_report"] is False


def test_run_detail_returns_the_manifest(client):
    payload = client.get("/api/runs/insat-demo").json()
    assert payload["factor"] == 2
    assert len(payload["frames"]) == 5
    assert payload["frames"][1]["synthetic"] is True


def test_missing_run_is_404(client):
    assert client.get("/api/runs/nope").status_code == 404


def test_frame_png_is_served(client):
    response = client.get("/api/runs/insat-demo/frames/2.png")
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/png"
    assert response.content[:8] == b"\x89PNG\r\n\x1a\n"


def test_out_of_range_frame_is_404(client):
    assert client.get("/api/runs/insat-demo/frames/99.png").status_code == 404


def test_both_animations_are_served(client):
    for kind in ("original", "interpolated"):
        response = client.get(f"/api/runs/insat-demo/animations/{kind}.gif")
        assert response.status_code == 200
        assert response.headers["content-type"] == "image/gif"


def test_unknown_animation_kind_is_rejected(client):
    assert client.get("/api/runs/insat-demo/animations/sideways.gif").status_code == 404


def test_report_is_served_when_present_and_404_when_not(client):
    assert client.get("/api/runs/insat-demo/report").json()["run_id"] == "insat-demo"
    assert client.get("/api/runs/goes-demo/report").status_code == 404


def test_netcdf_download(client):
    response = client.get("/api/runs/insat-demo/download")
    assert response.status_code == 200
    assert response.content[:3] in (b"CDF", b"\x89HD")


def test_path_traversal_in_run_id_is_rejected(client):
    for hostile in ("..", "../secrets", "..%2F..%2Fetc", "a/b"):
        assert client.get(f"/api/runs/{hostile}").status_code in (400, 404)


def test_missing_runs_directory_yields_an_empty_listing(tmp_path):
    client = TestClient(create_app(tmp_path / "does-not-exist"))
    assert client.get("/api/runs").json() == []


# --------------------------------------------------------------------------- static


def test_every_static_asset_exists():
    """The Vite build emits stable, unhashed entry names that FastAPI serves as-is."""
    for name in ("index.html", "styles.css", "app.js"):
        assert (STATIC / name).is_file(), name


def test_html_is_the_react_shell_loading_the_bundle():
    html = (STATIC / "index.html").read_text(encoding="utf-8")
    assert 'id="root"' in html
    assert "styles.css" in html
    assert "app.js" in html
    # Relative, so the page works under any mount path; the dev entry must be gone.
    assert 'src="./app.js"' in html
    assert "/src/main.tsx" not in html


def test_bundle_talks_to_the_documented_endpoints():
    js = (STATIC / "app.js").read_text(encoding="utf-8")
    for endpoint in (
        "/api/runs",
        "/frames/",
        "/metadata",
        "/report",
        "/head-to-head",
        "/download",
        "/api/health",
    ):
        assert endpoint in js, endpoint


def test_bundle_is_built_from_the_current_frontend_source():
    """Catches a stale bundle: one built before these Phase 1 components existed."""
    js = (STATIC / "app.js").read_text(encoding="utf-8")
    for marker in (
        "Frame player",
        "80° zenith limit",
        "± obs",
        "Region inspector",
        "Predicted σ (K)",
        "NOAA operational",
    ):
        assert marker in js, marker


def test_dashboard_is_served_at_the_root(tmp_path):
    client = TestClient(create_app(tmp_path / "runs"))
    response = client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers["content-type"]
    assert "Temporal Super Resolution" in response.text


def test_api_routes_still_win_over_the_static_mount(tmp_path):
    client = TestClient(create_app(tmp_path / "runs"))
    assert client.get("/api/health").json()["status"] == "ok"


# ------------------------------------------------------------- frame metadata


def test_frame_metadata_reports_extent_coverage_and_cloud_class(client):
    meta = client.get("/api/runs/insat-demo/frames/2/metadata").json()
    assert meta["run_id"] == "insat-demo"
    assert meta["sensor"] == "insat3dr"
    assert meta["index"] == 2
    assert meta["synthetic"] is False
    assert meta["bbox"] == pytest.approx([70.0, 10.0, 74.0, 14.0])
    assert meta["coverage_pct"] == 100.0
    assert meta["nan_count"] == 0
    # 245-249 K everywhere: cloudy (<270 K) but no deep tops (<220 K).
    assert meta["cloud_class"] == "stratiform"
    assert meta["cloud_class_basis"] == "observed"
    assert meta["cloud_class_frames"] == [0, 2, 4]
    assert meta["subsatellite_lon"] == 74.0
    assert meta["timestamp"].startswith("2026-09-04T06:30")


def test_synthetic_frame_metadata_names_its_bracketing_observations(client):
    meta = client.get("/api/runs/insat-demo/frames/1/metadata").json()
    assert meta["synthetic"] is True
    assert meta["cloud_class_basis"] == "bracketing_observations"
    assert meta["cloud_class_frames"] == [0, 2]


def test_frame_metadata_out_of_range_is_404(client):
    assert client.get("/api/runs/insat-demo/frames/5/metadata").status_code == 404
    assert client.get("/api/runs/insat-demo/frames/-1/metadata").status_code == 404


def test_frame_metadata_for_missing_run_is_404(client):
    assert client.get("/api/runs/nope/frames/0/metadata").status_code == 404


def test_frame_metadata_is_not_swallowed_by_the_png_route(client):
    """/frames/{index}.png and /frames/{index}/metadata must not shadow each other."""
    assert client.get("/api/runs/insat-demo/frames/2.png").headers["content-type"] == "image/png"
    assert "bbox" in client.get("/api/runs/insat-demo/frames/2/metadata").json()


# --------------------------------------- event-stratified endpoints


def _run_with_verdict(tmp_path):
    """A run directory whose report carries the head-to-head breakdown."""
    import json

    from sattsr.eval.plots import write_category_charts

    run = tmp_path / "r1"
    run.mkdir(parents=True)
    summary = {
        "counts": {"stratiform": 5, "convective": 4},
        "overall": {"model": {"psnr": 38.0}, "farneback": {"psnr": 37.0}, "linear": {"psnr": 33.0}},
        "by_category": {
            "stratiform": {
                "model": {"psnr": 38.0},
                "farneback": {"psnr": 39.0},
                "linear": {"psnr": 33.0},
            },
            "convective": {
                "model": {"psnr": 36.0},
                "farneback": {"psnr": 34.0},
                "linear": {"psnr": 30.0},
            },
        },
    }
    from sattsr.eval.report import head_to_head

    report = {"run_id": "r1", "summary": summary, "head_to_head": head_to_head(summary)}
    (run / "report.json").write_text(json.dumps(report), encoding="utf-8")
    write_category_charts(report, run)
    (run / "manifest.json").write_text(
        json.dumps(
            {
                "run_id": "r1",
                "sensor": "goes19",
                "created_at": "2026-01-01T00:00:00+00:00",
                "input_cadence_minutes": 10.0,
                "output_cadence_minutes": 5.0,
                "factor": 2,
                "n_original": 3,
                "n_synthetic": 2,
                "output_nc": "output.nc",
                "frames": [],
                "checkpoint": "best.pt",
                "model_version": "0.1.0",
            }
        ),
        encoding="utf-8",
    )
    return run


def test_head_to_head_endpoint_serves_the_verdict(tmp_path):
    from fastapi.testclient import TestClient

    from web.app import create_app

    _run_with_verdict(tmp_path)
    client = TestClient(create_app(tmp_path))
    body = client.get("/api/runs/r1/head-to-head").json()
    assert body["categories_won"] == ["convective"]
    assert body["by_category"]["stratiform"]["beats_farneback"] is False


def test_charts_are_served_as_svg(tmp_path):
    from fastapi.testclient import TestClient

    from web.app import create_app

    _run_with_verdict(tmp_path)
    client = TestClient(create_app(tmp_path))
    for name in ("category_margin", "category_metric"):
        r = client.get(f"/api/runs/r1/charts/{name}.svg")
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("image/svg+xml")


def test_unknown_chart_name_is_rejected(tmp_path):
    from fastapi.testclient import TestClient

    from web.app import create_app

    _run_with_verdict(tmp_path)
    client = TestClient(create_app(tmp_path))
    assert client.get("/api/runs/r1/charts/evil.svg").status_code == 404


def test_runs_listing_flags_chart_availability(tmp_path):
    from fastapi.testclient import TestClient

    from web.app import create_app

    _run_with_verdict(tmp_path)
    client = TestClient(create_app(tmp_path))
    assert client.get("/api/runs").json()[0]["has_charts"] is True


def test_a_report_without_the_verdict_says_to_rerun(tmp_path):
    import json

    from fastapi.testclient import TestClient

    from web.app import create_app

    run = _run_with_verdict(tmp_path)
    report = json.loads((run / "report.json").read_text(encoding="utf-8"))
    report.pop("head_to_head")
    (run / "report.json").write_text(json.dumps(report), encoding="utf-8")

    client = TestClient(create_app(tmp_path))
    r = client.get("/api/runs/r1/head-to-head")
    assert r.status_code == 404
    assert "re-run evaluate" in r.json()["detail"]


# ----------------------------------------------------- holdout validation fields


@pytest.fixture
def holdout_client(tmp_path):
    import torch

    from sattsr.infer.pipeline import run_inference
    from sattsr.infer.validation import render_validation_frames
    from tests.conftest import make_goes_series
    from tests.infer.test_pipeline import _checkpoint, _config

    raw = tmp_path / "raw"
    make_goes_series(raw, 5, step_minutes=30, size=48)
    run_dir = tmp_path / "runs" / "val"
    run_inference(
        _config(tmp_path),
        input_dir=raw,
        output_dir=run_dir,
        checkpoint=_checkpoint(tmp_path),
        factor=2,
        device=torch.device("cpu"),
        holdout=True,
    )
    render_run_frames(run_dir)
    render_validation_frames(run_dir)
    return TestClient(create_app(tmp_path / "runs")), run_dir


def _decode(response) -> np.ndarray:
    h, w = (int(v) for v in response.headers["x-field-shape"].split(","))
    return np.frombuffer(response.content, dtype="<f4").reshape(h, w)


@pytest.mark.parametrize(
    "kind,var,nc",
    [
        ("model", "brightness_temperature", "output.nc"),
        ("truth", "truth", "validation.nc"),
        ("farneback", "farneback", "validation.nc"),
    ],
)
def test_field_bytes_are_exactly_the_netcdf_values(holdout_client, kind, var, nc):
    """The pixel inspector reads these bytes; they must equal NumPy's values bit for bit."""
    import xarray as xr

    client, run_dir = holdout_client
    response = client.get(f"/api/runs/val/frames/1/field/{kind}")
    assert response.status_code == 200
    assert response.headers["x-field-units"] == "K"
    served = _decode(response)
    with xr.open_dataset(run_dir / nc) as ds:
        expected = np.asarray(ds[var].isel(time=1).values, dtype=np.float32)
    np.testing.assert_array_equal(served, expected)
    # Spot-check one pixel the way the frontend indexes it: data[row * width + col].
    row, col = 7, 11
    flat = np.frombuffer(response.content, dtype="<f4")
    assert flat[row * served.shape[1] + col] == expected[row, col]


def test_fields_are_gzipped_when_the_client_accepts_it(holdout_client):
    client, _ = holdout_client
    response = client.get("/api/runs/val/frames/1/field/model", headers={"Accept-Encoding": "gzip"})
    assert response.headers.get("content-encoding") == "gzip"
    assert _decode(response).dtype == np.dtype("<f4")  # httpx decodes transparently


def test_truth_for_an_observed_frame_is_404_not_nan(holdout_client):
    client, _ = holdout_client
    response = client.get("/api/runs/val/frames/0/field/truth")
    assert response.status_code == 404
    assert "no ground truth" in response.json()["detail"]


def test_unknown_field_kind_is_rejected(holdout_client):
    client, _ = holdout_client
    assert client.get("/api/runs/val/frames/1/field/secret").status_code == 404


def test_reference_pngs_and_validation_metrics_are_served(holdout_client):
    client, _ = holdout_client
    for kind in ("truth", "farneback"):
        png = client.get(f"/api/runs/val/frames/1/{kind}.png")
        assert png.status_code == 200 and png.content[:4] == b"\x89PNG"
    payload = client.get("/api/runs/val/validation").json()
    assert [f["index"] for f in payload["frames"]] == [1, 3]
    assert "psnr" in payload["frames"][0]["model"]
    listing = client.get("/api/runs").json()
    assert listing[0]["has_validation"] is True


def test_a_normal_run_has_no_validation(client):
    assert client.get("/api/runs/insat-demo/validation").status_code == 404
    assert client.get("/api/runs/insat-demo/frames/1/field/truth").status_code == 404
    assert client.get("/api/runs/insat-demo/frames/1/field/model").status_code == 200


# ------------------------------------------------------ export and monitoring


def test_a_single_frame_downloads_as_its_own_netcdf(client):
    response = client.get("/api/runs/insat-demo/frames/2/download.nc")
    assert response.status_code == 200
    assert response.content[:3] in (b"CDF", b"\x89HD")
    assert "insat-demo-002.nc" in response.headers["content-disposition"]


def test_an_out_of_range_frame_download_is_404(client):
    assert client.get("/api/runs/insat-demo/frames/99/download.nc").status_code == 404


def test_animations_are_offered_as_royalty_free_webp(client):
    response = client.get("/api/runs/insat-demo/animations/interpolated.webp")
    assert response.status_code == 200
    assert response.content[:4] == b"RIFF" and response.content[8:12] == b"WEBP"
    assert client.get("/api/runs/insat-demo/animations/sideways.webp").status_code == 404


def test_a_batch_export_runs_and_can_be_downloaded(client):
    import zipfile
    from io import BytesIO

    job = client.post(
        "/api/runs/insat-demo/exports", json={"format": "png", "start": 0, "end": 2}
    ).json()
    assert job["total"] == 3 and job["run_id"] == "insat-demo"

    # TestClient runs background tasks before the response is returned to us.
    status = client.get(f"/api/exports/{job['job_id']}").json()
    assert status["state"] == "done", status
    payload = client.get(f"/api/exports/{job['job_id']}/download")
    assert payload.status_code == 200
    with zipfile.ZipFile(BytesIO(payload.content)) as zf:
        assert len(zf.namelist()) == 3


def test_export_requests_are_validated(client):
    assert client.post("/api/runs/insat-demo/exports", json={"format": "mp4"}).status_code == 400
    assert (
        client.post("/api/runs/insat-demo/exports", json={"start": 3, "end": 1}).status_code == 400
    )
    assert client.get("/api/exports/deadbeef").status_code == 404


def test_health_reports_measured_numbers_only(client):
    client.get("/api/runs")  # generate some traffic to measure
    health = client.get("/api/health/model").json()
    assert health["requests"] >= 1
    assert health["errors"] == 0 and health["error_rate"] == 0.0
    assert health["latency_ms"]["samples"] >= 1
    assert health["queue_depth"] == 0
    assert "available" in health["gpu"]
    assert "disk_free_gb" in health["host"] or "error" in health["host"]


def test_failed_requests_show_up_in_the_error_rate(tmp_path):
    from sattsr.monitor import RequestStats

    stats = RequestStats()
    stats.record(0.01, failed=False)
    stats.record(0.02, failed=True)
    snap = stats.snapshot()
    assert snap["requests"] == 2 and snap["errors"] == 1 and snap["error_rate"] == 0.5
    assert snap["latency_ms"]["p50"] is not None


def test_ingest_status_reads_the_cache_index(tmp_path):
    from datetime import datetime, timedelta

    import numpy as np

    from sattsr.data.index import FrameRef, save_index

    cache = tmp_path / "cache" / "goes19"
    cache.mkdir(parents=True)
    t0 = datetime(2025, 3, 1, tzinfo=UTC)
    refs = []
    for i in range(3):
        ts = t0 + timedelta(hours=12 * i)
        path = cache / f"{i}.npy"
        np.save(path, np.zeros((4, 4), dtype=np.float32))
        refs.append(FrameRef(ts, path, "goes19"))
    save_index(refs, cache / "index.json")

    client = TestClient(create_app(tmp_path / "runs", cache_dir=tmp_path / "cache"))
    payload = client.get("/api/ingest/status").json()
    sensor = payload["sensors"][0]
    assert sensor["sensor"] == "goes19" and sensor["frames"] == 3 and sensor["days"] == 2
    assert sensor["bytes"] > 0
    assert payload["recent"][0]["state"] == "cached"


def test_ingest_status_counts_cache_bytes_once_per_index_version(tmp_path, monkeypatch):
    # Walking a real cache stats every file (seconds on 40 GB) and the Monitor tab
    # polls every few seconds, so the byte count is kept until the index changes.
    import os
    from datetime import datetime

    import numpy as np

    from sattsr import monitor
    from sattsr.data.index import FrameRef, save_index

    monitor._BYTES_CACHE.clear()
    cache = tmp_path / "cache" / "goes19"
    cache.mkdir(parents=True)
    path = cache / "0.npy"
    np.save(path, np.zeros((4, 4), dtype=np.float32))
    index = cache / "index.json"
    save_index([FrameRef(datetime(2025, 3, 1, tzinfo=UTC), path, "goes19")], index)

    walks = []
    real_walk = monitor._dir_bytes
    monkeypatch.setattr(monitor, "_dir_bytes", lambda p: walks.append(p) or real_walk(p))

    first = monitor.ingest_status(tmp_path / "cache")[0]["bytes"]
    assert monitor.ingest_status(tmp_path / "cache")[0]["bytes"] == first
    assert len(walks) == 1

    # Preprocessing rewrites the index when it caches more: the count follows.
    np.save(cache / "1.npy", np.zeros((64, 64), dtype=np.float32))
    stat = index.stat()
    os.utime(index, ns=(stat.st_atime_ns, stat.st_mtime_ns + 1_000_000_000))
    assert monitor.ingest_status(tmp_path / "cache")[0]["bytes"] > first
    assert len(walks) == 2


def test_ingest_status_says_so_when_there_is_no_cache(tmp_path):
    client = TestClient(create_app(tmp_path / "runs", cache_dir=tmp_path / "nope"))
    payload = client.get("/api/ingest/status").json()
    assert payload["exists"] is False and payload["sensors"] == []


# ------------------------------------------------------------ wind validation


def test_winds_are_only_compared_for_synthetic_frames(holdout_client):
    client, _ = holdout_client
    observed = client.get("/api/runs/val/frames/0/amv")
    assert observed.status_code == 400
    assert "synthetic" in observed.json()["detail"]
    assert client.get("/api/runs/val/frames/99/amv").status_code == 404


def test_the_wind_report_names_its_reference_and_scores_each_set(holdout_client, tmp_path):
    client, run_dir = holdout_client
    payload = client.get("/api/runs/val/frames/1/amv").json()

    assert payload["index"] == 1 and payload["bracket"] == [0, 2]
    labels = [s["label"] for s in payload["sets"]]
    assert labels == ["observed", "model", "truth"], "all three must be reported together"
    for entry in payload["sets"]:
        assert set(entry["comparison"]) >= {"matched", "speed_bias", "direction_mae", "vector_rmse"}

    # No operational granules in this fixture, so the report says so rather than
    # inventing a reference.
    assert payload["reference"]["count"] == 0
    assert "fetch_dmw" in payload["reference"]["note"]
    assert (run_dir / "amv" / "001.json").is_file(), "the report is memoised beside the run"


def test_variance_is_served_from_the_product_not_the_validation_file(tmp_path):
    """Regression: the has_truth gate was applied to every non-model field."""
    import numpy as np
    import torch

    from sattsr.config import ModelConfig
    from sattsr.infer.pipeline import run_inference
    from sattsr.models.interpolator import build_model
    from sattsr.train.checkpoint import save_checkpoint
    from tests.conftest import make_goes_series
    from tests.infer.test_pipeline import _config

    cfg = ModelConfig(base_channels=8, scales=[2, 1], use_raft_init=False, variance_head=True)
    checkpoint = save_checkpoint(
        tmp_path / "var.pt", model=build_model(cfg), epoch=0, best_metric=0.0
    )
    config = _config(tmp_path)
    config.model.variance_head = True

    raw = tmp_path / "raw"
    make_goes_series(raw, 5, step_minutes=30, size=48)
    manifest = run_inference(
        config,
        input_dir=raw,
        output_dir=tmp_path / "runs" / "v",
        checkpoint=checkpoint,
        factor=2,
        device=torch.device("cpu"),
        holdout=True,
    )
    assert manifest.has_variance is True

    client = TestClient(create_app(tmp_path / "runs"))
    for index in (0, 1):
        response = client.get(f"/api/runs/v/frames/{index}/field/variance")
        assert response.status_code == 200, response.text
        h, w = (int(v) for v in response.headers["x-field-shape"].split(","))
        values = np.frombuffer(response.content, dtype="<f4").reshape(h, w)
        assert np.isfinite(values).all()
    listing = client.get("/api/runs").json()
    assert listing[0]["has_variance"] is True


# ------------------------------------------------- animation provenance (export)


def test_animations_are_built_stamped_and_an_old_unstamped_cache_is_never_served(client, tmp_path):
    # Find the run directory through the filesystem the fixture used.
    import glob

    run_dir = Path(glob.glob(str(tmp_path / "runs" / "insat-demo"))[0])
    anim = run_dir / "animations"
    # A leftover from before stamping existed: must not be served.
    (anim / "interpolated.webp").write_bytes(b"UNSTAMPED-LEGACY")
    response = client.get("/api/runs/insat-demo/animations/interpolated.webp")
    assert response.status_code == 200
    assert response.content != b"UNSTAMPED-LEGACY"
    assert (anim / "interpolated.stamped.webp").is_file()

    gif = client.get("/api/runs/insat-demo/animations/interpolated.gif")
    assert gif.status_code == 200 and gif.headers["content-type"] == "image/gif"
    assert (anim / "interpolated.stamped.gif").is_file()


def test_source_frames_are_untouched_by_animation_export(client, tmp_path):
    frame = tmp_path / "runs" / "insat-demo" / "frames" / "001.png"
    before = frame.read_bytes()
    assert client.get("/api/runs/insat-demo/animations/interpolated.webp").status_code == 200
    assert client.get("/api/runs/insat-demo/animations/original.gif").status_code == 200
    assert frame.read_bytes() == before
