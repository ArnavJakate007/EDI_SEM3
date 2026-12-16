"""Smoke test: one epoch of 1-min training on CPU with minimal data."""

import subprocess
import sys


def test_train_smoke_1_epoch():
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
        ],
        capture_output=True,
        text=True,
        cwd="c:/EDI-SEM3",
    )
    assert result.returncode == 0, (
        f"train_1min.py --smoke exited {result.returncode}\n"
        f"stdout: {result.stdout[-2000:]}\n"
        f"stderr: {result.stderr[-2000:]}"
    )
