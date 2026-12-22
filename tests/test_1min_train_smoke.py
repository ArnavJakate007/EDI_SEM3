"""Smoke test: one epoch of 1-min training on CPU with minimal data."""

import subprocess
import sys
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[1]
MANIFEST = REPO_ROOT / "experiments" / "manifests" / "split_1min_v1.csv"


@pytest.mark.slow
@pytest.mark.skipif(not MANIFEST.exists(), reason="1-min manifest not present")
def test_train_smoke_1_epoch(tmp_path):
    """Smoke run writes to a temp dir so it never touches checkpoints/."""
    ckpt_dir = tmp_path / "smoke_s1337"
    result = subprocess.run(
        [
            sys.executable,
            "scripts/train_1min.py",
            "--config",
            "configs/paper_classical_1min.yaml",
            "--seed",
            "1337",
            "--epochs",
            "1",
            "--batch-size",
            "1",
            "--device",
            "cpu",
            "--num-workers",
            "0",
            "--smoke",
            "--checkpoint-dir",
            str(ckpt_dir),
        ],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )
    assert result.returncode == 0, (
        f"train_1min.py --smoke exited {result.returncode}\n"
        f"stdout: {result.stdout[-2000:]}\n"
        f"stderr: {result.stderr[-2000:]}"
    )


@pytest.mark.skipif(not MANIFEST.exists(), reason="1-min manifest not present")
def test_train_refuses_to_overwrite_existing_checkpoint(tmp_path):
    """train_1min.py must exit non-zero when the checkpoint dir already exists."""
    ckpt_dir = tmp_path / "guard_test"
    ckpt_dir.mkdir()
    (ckpt_dir / "best.pt").write_bytes(b"dummy")  # simulate existing checkpoint

    result = subprocess.run(
        [
            sys.executable,
            "scripts/train_1min.py",
            "--config",
            "configs/paper_classical_1min.yaml",
            "--seed",
            "1337",
            "--smoke",
            "--checkpoint-dir",
            str(ckpt_dir),
        ],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
    )
    assert result.returncode != 0, (
        "train_1min.py should refuse to overwrite an existing checkpoint dir"
    )
    assert "force" in result.stderr.lower() or "force" in result.stdout.lower(), (
        "Error message should mention --force"
    )
