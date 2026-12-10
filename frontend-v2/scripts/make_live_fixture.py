"""Build a tiny run directory with the backend's OWN writers, for contract-testing the live client.

The pixel values are fabricated (a drifting smoothed-noise field) and the "model" is a plain
cross-fade. This is a plumbing fixture: it proves the frontend reads the real API shapes. It says
nothing about SatTSR's quality, and nothing in the UI may present it as a result.

    PYTHONPATH=<repo>/src:<repo> python3 scripts/make_live_fixture.py /tmp/live_runs
"""
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
from scipy.ndimage import gaussian_filter

from sattsr.geo.grid import TargetGrid
from sattsr.infer.pipeline import RunManifest, write_manifest
from sattsr.infer.validation import build_validation, render_validation_frames, write_validation
from sattsr.io.base import Frame
from sattsr.io.writer import write_frames_nc
from sattsr.viz.frames import render_run_animations, render_run_frames

root = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/live_runs")
rng = np.random.default_rng(7)
grid = TargetGrid(lat_min=10.0, lat_max=20.0, lon_min=70.0, lon_max=82.0, resolution_deg=0.05)
H, W = grid.shape
base = gaussian_filter(rng.standard_normal((H, W)), 6)
base = (base - base.min()) / (base.max() - base.min())

def scene(t_idx: int) -> np.ndarray:
    shifted = np.roll(base, (t_idx, 3 * t_idx), axis=(0, 1))
    return (292.0 - 80.0 * np.clip((shifted - 0.45) / 0.4, 0, 1) ** 1.2).astype(np.float32)

def build(run_id: str, holdout: bool, variance: bool) -> None:
    t0 = datetime(2026, 9, 4, 6, 0, tzinfo=timezone.utc)
    truth_frames = [Frame(t0 + timedelta(minutes=15 * i), scene(i), "insat3dr", Path("x.h5")) for i in range(9)]
    flags = [i % 2 == 1 for i in range(9)]
    frames = []
    for i, f in enumerate(truth_frames):
        if not flags[i]:
            frames.append(f)
        else:  # stand-in "model": cross-fade of the bracketing observations
            frames.append(Frame(f.timestamp, 0.5 * (truth_frames[i - 1].bt + truth_frames[i + 1].bt), "insat3dr", Path("x.h5")))
    var = None
    if variance:
        var = np.full((9, H, W), np.nan, dtype=np.float32)
        for i, fl in enumerate(flags):
            if fl:
                var[i] = (1.0 + 4.0 * gaussian_filter(rng.random((H, W)), 8)).astype(np.float32)
    run_dir = root / run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    write_frames_nc(run_dir / "output.nc", frames, grid, synthetic=flags, model_version="fixture", variance=var)
    render_run_frames(run_dir)
    render_run_animations(run_dir, fps=4)
    nc_val = None
    if holdout:
        held_out = [truth_frames[i] for i in range(9) if flags[i]]
        truth, fb, records, rel = build_validation(frames, flags, held_out, cadence_minutes=15.0, data_range=150.0, variance=var)
        nc_val = write_validation(run_dir, frames, truth, fb, records, grid, factor=2, cadence_minutes=15.0, reliability=rel).name
        render_validation_frames(run_dir)
    write_manifest(run_dir, RunManifest(
        run_id=run_id, sensor="insat3dr", created_at=t0, input_cadence_minutes=30.0, output_cadence_minutes=15.0, factor=2,
        n_original=sum(1 for f in flags if not f), n_synthetic=sum(flags), output_nc="output.nc",
        frames=[{"index": i, "timestamp": f.timestamp.isoformat(), "synthetic": bool(s)} for i, (f, s) in enumerate(zip(frames, flags))],
        checkpoint="fixture.pt", model_version="fixture", holdout=holdout, validation_nc=nc_val, has_variance=variance,
    ))

def write_fixture_report(run_id: str) -> None:
    """A report.json written by the backend's own write_report, from INVENTED scores (plumbing only), so the
    live client's report / head-to-head parsing is exercised against the real writer's output."""
    from sattsr.eval.events import EventCategory
    from sattsr.eval.report import CoolingBand, SampleResult, write_report
    cats = [EventCategory.CLEAR, EventCategory.STRATIFORM, EventCategory.CONVECTIVE, EventCategory.CYCLONIC]
    t0 = datetime(2026, 9, 4, 6, 0, tzinfo=timezone.utc)
    results = []
    for i in range(8):
        cat = cats[i % 4]
        ts = t0 + timedelta(minutes=15 * i)
        for method, bump in (("model", 0.0), ("farneback", 0.25), ("linear", 0.4)):
            m = {"mse": 4 + bump * 3 + i * 0.1, "mae": 1.4 + bump + i * 0.02, "rmse": 2.0 + bump, "psnr": 30 - bump * 4, "ssim": 0.9 - bump * 0.1,
                 "fsim": 0.88 - bump * 0.05, "displacement_error": 0.6 + bump, "csi": 0.5, "pod": 0.6, "far": 0.2}
            if method == "model" and cat is EventCategory.CYCLONIC:
                m["psnr"] = 28.5   # the model loses PSNR on one category, so the verdict is not uniform
            results.append(SampleResult(ts, cat, method, m, CoolingBand.STEADY))
    write_report(root / run_id / "report.json", results, run_id=run_id, config_summary={"note": "fabricated fixture"},
                 notes="FIXTURE: invented numbers, plumbing only. Says nothing about SatTSR.")


build("fixture-holdout-sigma", holdout=True, variance=True)
write_fixture_report("fixture-holdout-sigma")
build("fixture-plain", holdout=False, variance=False)
print("built", sorted(p.name for p in root.iterdir()))
