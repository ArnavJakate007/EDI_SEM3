"""The re-score integrity check must reach the right verdict in every case.

It decides whether the protocol-corrected secondary analysis counts at all, so it is
tested on fabricated runs before it judges the real one. Its first version reported
VALID with zero comparisons made: a string replacement that should have added the
INCOMPLETE branch silently failed to apply.
"""

from __future__ import annotations

import csv
import json
import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "compare_rescore.py"
SEEDS = (1337, 2024, 7)
BASE = datetime(2025, 4, 10, 4, 0, 20, tzinfo=UTC)


def _world(tmp: Path, *, degraded_t1: datetime | None = None):
    """Manifests, a frame cache and an original run for three seeds, two triplets each."""
    stamps = [BASE + timedelta(minutes=10 * i) for i in range(4)]  # t0..t2 for 2 triplets
    cache = tmp / "cache"
    for ts in stamps:
        d = cache / ts.strftime("%Y%m%d")
        d.mkdir(parents=True, exist_ok=True)
        a = np.full((8, 8), 260.0, np.float32)
        if degraded_t1 is not None and ts == degraded_t1:
            a[:4] = np.nan
        np.save(d / f"{ts.strftime('%H%M%S')}.npy", a)
    triplets = [(stamps[0], stamps[1], stamps[2]), (stamps[1], stamps[2], stamps[3])]
    man = tmp / "experiments" / "manifests"
    man.mkdir(parents=True)
    for seed in SEEDS:
        with (man / f"final_split_v1_s{seed}.csv").open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=["split", "t0", "t1", "t2"])
            w.writeheader()
            for t0, t1, t2 in triplets:
                w.writerow(
                    {
                        "split": "test",
                        "t0": t0.isoformat(),
                        "t1": t1.isoformat(),
                        "t2": t2.isoformat(),
                    }
                )
    return cache, triplets


def _report(triplets, model_mae=1.0, fb_mae=1.2, bump: dict | None = None) -> dict:
    bump = bump or {}
    samples = []
    for _, t1, _ in triplets:
        for method, mae in (("model", model_mae), ("farneback", fb_mae), ("linear", 2.0)):
            samples.append(
                {
                    "timestamp": t1.isoformat(),
                    "method": method,
                    "metrics": {"mae": mae + bump.get((t1, method), 0.0)},
                }
            )
    return {"samples": samples}


def _write_run(directory: Path, triplets, **kw):
    directory.mkdir(parents=True, exist_ok=True)
    for seed in SEEDS:
        for arm in ("classical", "raft"):
            (directory / f"test_clean_{arm}_s{seed}.json").write_text(
                json.dumps(_report(triplets, **kw)), encoding="utf-8"
            )


def _run(tmp: Path, cache: Path):
    done = subprocess.run(
        [
            sys.executable,
            str(SCRIPT),
            "--original",
            str(tmp / "orig"),
            "--fixed",
            str(tmp / "fixed"),
            "--cache",
            str(cache),
        ],
        capture_output=True,
        text=True,
        cwd=tmp,
    )
    return done.returncode, done.stdout


def test_nothing_rescored_is_incomplete_not_valid(tmp_path):
    cache, tri = _world(tmp_path)
    _write_run(tmp_path / "orig", tri)
    code, out = _run(tmp_path, cache)
    assert "INCOMPLETE" in out and "VALID" not in out.split("re-score")[-1]
    assert code == 1


def test_an_identical_rescore_is_valid(tmp_path):
    cache, tri = _world(tmp_path)
    _write_run(tmp_path / "orig", tri)
    _write_run(tmp_path / "fixed", tri)
    code, out = _run(tmp_path, cache)
    assert "re-score VALID" in out and code == 0


def test_gpu_noise_on_clean_triplets_is_tolerated(tmp_path):
    cache, tri = _world(tmp_path)
    _write_run(tmp_path / "orig", tri)
    _write_run(tmp_path / "fixed", tri, bump={(tri[0][1], "model"): 2e-4})
    code, out = _run(tmp_path, cache)
    assert "re-score VALID" in out and code == 0


def test_a_changed_clean_triplet_voids_the_rescore(tmp_path):
    """The fill cannot change a triplet with nothing missing; if it changed, something
    else did."""
    cache, tri = _world(tmp_path)
    _write_run(tmp_path / "orig", tri)
    _write_run(tmp_path / "fixed", tri, bump={(tri[0][1], "model"): 0.05})
    code, out = _run(tmp_path, cache)
    assert "VOID" in out and code == 1


def test_a_changed_baseline_voids_the_rescore(tmp_path):
    cache, tri = _world(tmp_path)
    _write_run(tmp_path / "orig", tri)
    _write_run(tmp_path / "fixed", tri, bump={(tri[1][1], "farneback"): 1e-6})
    code, out = _run(tmp_path, cache)
    assert "VOID" in out and code == 1


def test_a_changed_degraded_triplet_is_the_expected_effect(tmp_path):
    """The one place the fill is allowed to change the model's score."""
    cache, tri = _world(tmp_path, degraded_t1=BASE + timedelta(minutes=10))
    _write_run(tmp_path / "orig", tri)
    _write_run(
        tmp_path / "fixed", tri, bump={(tri[0][1], "model"): -5.0, (tri[1][1], "model"): -5.0}
    )
    code, out = _run(tmp_path, cache)
    assert "re-score VALID" in out and code == 0
    assert "degraded" in out
