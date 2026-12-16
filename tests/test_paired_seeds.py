"""Validate the test-split analysis on planted effects, before it sees real data.

An analysis script checked only against the numbers it is meant to interpret cannot be
checked at all: whatever it prints looks like the answer. So the pre-registered
analysis is exercised here on fabricated reports whose true effect is known, including
the two cases that decide the paper -- a real effect that must be ACCEPTED and a null
that must be REJECTED.

This project has already had an analysis produce a confidently wrong verdict (an
unpaired test on a paired design, reporting p = 0.419 where paired gave 0.036). Finding
that after seeing the real numbers is how a wrong verdict survives.
"""

from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[1]
SCRIPT = REPO_ROOT / "scripts" / "paired_seeds.py"
_START = datetime(2025, 3, 3, tzinfo=UTC)


def _module():
    spec = importlib.util.spec_from_file_location("paired_seeds", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _report(
    path: Path,
    *,
    model_mae: float,
    fb_mae: float,
    model_psnr: float,
    fb_psnr: float,
    n_weeks=8,
    per_week=6,
    jitter=0.0,
    seed=0,
):
    """A report shaped like `sattsr evaluate`'s output, with a known planted margin."""
    rng = np.random.default_rng(seed)
    samples = []
    for w in range(n_weeks):
        shift = rng.normal(0.0, jitter) if jitter else 0.0
        for i in range(per_week):
            stamp = (_START + timedelta(weeks=w, minutes=20 * i)).isoformat()
            for method, mae, psnr in (
                ("model", model_mae + shift, model_psnr - shift),
                ("farneback", fb_mae, fb_psnr),
                ("linear", fb_mae * 2, fb_psnr - 5),
            ):
                samples.append(
                    {
                        "timestamp": stamp,
                        "category": "stratiform",
                        "method": method,
                        "metrics": {
                            "mae": mae,
                            "rmse": mae * 1.3,
                            "psnr": psnr,
                            "ssim": 0.97,
                            "mse": (mae * 1.3) ** 2,
                        },
                    }
                )
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(
            {
                "run_id": path.stem,
                "summary": {"methods": ["model", "farneback", "linear"]},
                "config": {
                    "provenance": {
                        "split": "test",
                        "split_is_reportable": True,
                        "n_scored": len(samples) // 3,
                    }
                },
                "samples": samples,
            }
        ),
        encoding="utf-8",
    )


def _write_seeds(
    reports: Path,
    *,
    classical_psnr,
    raft_psnr,
    model_mae=1.10,
    fb_mae=1.25,
    fb_psnr=40.0,
    jitter=0.0,
):
    """One classical and one raft report per seed, with per-seed PSNR planted."""
    for i, seed in enumerate((1337, 2024, 7)):
        _report(
            reports / f"test_clean_classical_s{seed}.json",
            model_mae=model_mae,
            fb_mae=fb_mae,
            model_psnr=classical_psnr[i],
            fb_psnr=fb_psnr,
            jitter=jitter,
            seed=i,
        )
        _report(
            reports / f"test_clean_raft_s{seed}.json",
            model_mae=model_mae + 0.05,
            fb_mae=fb_mae,
            model_psnr=raft_psnr[i],
            fb_psnr=fb_psnr,
            jitter=jitter,
            seed=i + 50,
        )


def _run(reports: Path, tmp_path: Path) -> str:
    out = tmp_path / "result.md"
    done = subprocess.run(
        [sys.executable, str(SCRIPT), "--reports", str(reports), "--out", str(out)],
        capture_output=True,
        text=True,
        cwd=REPO_ROOT,
    )
    assert done.returncode == 0, done.stderr
    return out.read_text(encoding="utf-8")


def test_a_real_effect_is_accepted(tmp_path):
    """Model clearly better than Farneback on MAE and RMSE in every seed."""
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[41.0, 41.2, 40.8], raft_psnr=[40.2, 40.3, 40.1])
    text = _run(reports, tmp_path)
    assert "**H1**" in text and "ACCEPTED" in text
    h1 = next(ln for ln in text.splitlines() if ln.startswith("**H1**"))
    assert "3 of 3 seeds pass" in h1, h1


def test_a_null_effect_is_rejected(tmp_path):
    """Model identical to Farneback must not be reported as an improvement."""
    reports = tmp_path / "reports"
    _write_seeds(
        reports,
        classical_psnr=[40.0, 40.0, 40.0],
        raft_psnr=[40.0, 40.0, 40.0],
        model_mae=1.25,
        fb_mae=1.25,
    )
    text = _run(reports, tmp_path)
    h1 = next(ln for ln in text.splitlines() if ln.startswith("**H1**"))
    assert "REJECTED" in h1, h1
    assert "0 of 3 seeds pass" in h1, h1


def test_a_model_that_is_worse_is_not_accepted(tmp_path):
    """The acceptance rule requires a positive margin, not merely a tight interval."""
    reports = tmp_path / "reports"
    _write_seeds(
        reports,
        classical_psnr=[39.0, 39.1, 38.9],
        raft_psnr=[39.0, 39.0, 39.0],
        model_mae=1.60,
        fb_mae=1.25,
    )
    text = _run(reports, tmp_path)
    h1 = next(ln for ln in text.splitlines() if ln.startswith("**H1**"))
    assert "REJECTED" in h1, h1


def test_h2_needs_every_seed_positive(tmp_path):
    """Two up, one down is not 'all three positive', however good the mean looks."""
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[42.0, 42.0, 39.0], raft_psnr=[40.0, 40.0, 40.0])
    text = _run(reports, tmp_path)
    h2 = next(ln for ln in text.splitlines() if ln.startswith("**H2**"))
    assert "all positive = False" in h2, h2
    assert "REJECTED" in h2, h2


def test_h2_rejects_a_positive_effect_below_the_threshold(tmp_path):
    """All three positive but mean under +0.3 dB fails the pre-registered rule."""
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[40.1, 40.1, 40.1], raft_psnr=[40.0, 40.0, 40.0])
    text = _run(reports, tmp_path)
    h2 = next(ln for ln in text.splitlines() if ln.startswith("**H2**"))
    assert "all positive = True" in h2, h2
    assert "REJECTED" in h2, h2


def test_h2_accepts_a_consistent_effect_above_the_threshold(tmp_path):
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[40.9, 41.0, 40.8], raft_psnr=[40.0, 40.0, 40.0])
    text = _run(reports, tmp_path)
    h2 = next(ln for ln in text.splitlines() if ln.startswith("**H2**"))
    assert "ACCEPTED" in h2, h2


def test_the_pairing_is_across_files_and_by_timestamp(tmp_path):
    """H2 compares two reports' `model` rows, which only works if matched by time."""
    mod = _module()
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[41.0, 41.0, 41.0], raft_psnr=[40.0, 40.0, 40.0])
    classical = json.loads(
        (reports / "test_clean_classical_s1337.json").read_text(encoding="utf-8")
    )
    raft = json.loads((reports / "test_clean_raft_s1337.json").read_text(encoding="utf-8"))
    merged = mod.relabel(classical["samples"], "model", "classical") + mod.relabel(
        raft["samples"], "model", "raft"
    )
    assert {r["method"] for r in merged} == {"classical", "raft"}
    paired = mod.pair_samples(merged, metric="psnr", a="classical", b="raft")
    assert paired.n_samples == 48
    assert len(paired.blocks) == 8


def test_a_partially_scored_sweep_is_reported_as_unresolved(tmp_path):
    """Two seeds cannot answer a three-seed rule, and must not be made to."""
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[41.0, 41.2, 40.8], raft_psnr=[40.2, 40.3, 40.1])
    (reports / "test_clean_raft_s7.json").unlink()
    text = _run(reports, tmp_path)
    assert "Seeds partially scored: [7]" in text
    h2 = next(ln for ln in text.splitlines() if ln.startswith("**H2**"))
    assert "UNRESOLVED" in h2, h2


def test_per_week_direction_counts_weeks_not_samples(tmp_path):
    mod = _module()
    reports = tmp_path / "reports"
    _write_seeds(reports, classical_psnr=[41.0, 41.0, 41.0], raft_psnr=[40.0, 40.0, 40.0])
    samples = json.loads((reports / "test_clean_classical_s1337.json").read_text(encoding="utf-8"))[
        "samples"
    ]
    wins, total = mod.per_week_direction(samples, a="model", b="farneback")
    assert total == 8
    assert wins == 8


def test_no_reports_is_an_error_not_an_empty_table(tmp_path):
    done = subprocess.run(
        [sys.executable, str(SCRIPT), "--reports", str(tmp_path / "nope")],
        capture_output=True,
        text=True,
        cwd=REPO_ROOT,
    )
    assert done.returncode == 1
    assert "no test_clean_" in done.stdout
