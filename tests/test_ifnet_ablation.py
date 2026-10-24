"""The ablation's decision rule, validated on planted effects before real reports exist.

Each verdict the pre-registration names is reached on fabricated data whose truth is
known, plus the case it did not name -- a mean inside the margin with one seed far
outside it -- which must be reported as inconclusive rather than forced into a label.
"""

from __future__ import annotations

import importlib.util
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "ifnet_ablation.py"
START = datetime(2025, 3, 3, tzinfo=timezone.utc)


def _mod():
    spec = importlib.util.spec_from_file_location("ifnet_ablation", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _samples(model_mae: float, fb_mae: float | None = None, weeks=8, per=5):
    rows = []
    for w in range(weeks):
        for i in range(per):
            ts = (START + timedelta(weeks=w, minutes=20 * i)).isoformat()
            rows.append({"timestamp": ts, "method": "model", "metrics": {"mae": model_mae}})
            if fb_mae is not None:
                rows.append({"timestamp": ts, "method": "farneback",
                             "metrics": {"mae": fb_mae}})
    return rows


def _write(reports: Path, *, a0=0.80, fb=0.88, arm_maes: dict):
    """A0 at `a0` against Farneback at `fb` (margin 0.08, delta 0.02); arms as given."""
    reports.mkdir(parents=True, exist_ok=True)
    for seed in (1337, 2024, 7):
        (reports / f"val_A0_s{seed}.json").write_text(
            json.dumps({"samples": _samples(a0, fb)}), encoding="utf-8")
        for arm, per_seed in arm_maes.items():
            (reports / f"val_{arm}_s{seed}.json").write_text(
                json.dumps({"samples": _samples(per_seed[seed])}), encoding="utf-8")


def test_delta_is_a_quarter_of_the_controls_margin(tmp_path):
    _write(tmp_path, arm_maes={})
    res = _mod().analyse(tmp_path)
    assert res["delta"] == pytest.approx(0.25 * 0.08)


def test_a_smaller_model_that_is_better_everywhere_is_superior(tmp_path):
    _write(tmp_path, arm_maes={"width": {1337: 0.79, 2024: 0.78, 7: 0.795}})
    assert _mod().analyse(tmp_path)["arms"]["width"]["verdict"] == "superior"


def test_a_small_loss_inside_the_margin_is_non_inferior(tmp_path):
    _write(tmp_path, arm_maes={"depth": {1337: 0.81, 2024: 0.805, 7: 0.815}})
    res = _mod().analyse(tmp_path)
    assert res["arms"]["depth"]["verdict"] == "non-inferior"
    assert res["arms"]["depth"]["mean_d"] == pytest.approx(0.01)


def test_a_loss_at_or_beyond_the_margin_is_inferior(tmp_path):
    _write(tmp_path, arm_maes={"scales": {1337: 0.83, 2024: 0.82, 7: 0.825}})
    assert _mod().analyse(tmp_path)["arms"]["scales"]["verdict"] == "inferior"


def test_one_seed_far_outside_the_margin_is_inconclusive_not_relabelled(tmp_path):
    """Mean inside delta, one seed beyond 2 delta: undefined by the pre-registration."""
    _write(tmp_path, arm_maes={"width": {1337: 0.75, 2024: 0.80, 7: 0.845}})
    res = _mod().analyse(tmp_path)
    assert res["arms"]["width"]["mean_d"] < res["delta"]
    assert res["arms"]["width"]["verdict"] == "inconclusive"


def test_a_missing_seed_leaves_the_arm_unresolved(tmp_path):
    _write(tmp_path, arm_maes={"depth": {1337: 0.81, 2024: 0.805, 7: 0.815}})
    (tmp_path / "val_depth_s7.json").unlink()
    assert _mod().analyse(tmp_path)["arms"]["depth"]["verdict"] == "unresolved"


def test_arms_scored_on_different_triplets_are_not_compared(tmp_path):
    _write(tmp_path, arm_maes={"depth": {1337: 0.81, 2024: 0.805, 7: 0.815}})
    shifted = _samples(0.81, weeks=8, per=4)          # fewer triplets than the control
    (tmp_path / "val_depth_s1337.json").write_text(json.dumps({"samples": shifted}),
                                                   encoding="utf-8")
    res = _mod().analyse(tmp_path)
    assert "error" in res["arms"]["depth"]["per_seed"][1337]
    assert res["arms"]["depth"]["verdict"] == "unresolved"


# --- H4': the same rule over the mesoscale test reports ------------------------------

def _write_h4(reports: Path, *, a0=0.80, fb=0.88, width: dict):
    reports.mkdir(parents=True, exist_ok=True)
    for seed in (1337, 2024, 7):
        (reports / f"test_clean_classical_s{seed}.json").write_text(
            json.dumps({"samples": _samples(a0, fb)}), encoding="utf-8")
        (reports / f"test_ifnet_width_s{seed}.json").write_text(
            json.dumps({"samples": _samples(width[seed], fb)}), encoding="utf-8")


def test_h4_reads_the_test_reports_and_applies_the_same_rule(tmp_path):
    _write_h4(tmp_path, width={1337: 0.805, 2024: 0.81, 7: 0.803})
    res = _mod().analyse_h4(tmp_path)
    assert res["delta"] == pytest.approx(0.02)
    assert res["arms"]["width"]["verdict"] == "non-inferior"


def test_h4_is_not_evaluable_when_the_control_has_no_advantage(tmp_path):
    """If H1' fails there is no margin to preserve; judging against it means nothing."""
    _write_h4(tmp_path, a0=0.90, fb=0.88, width={1337: 0.95, 2024: 0.95, 7: 0.95})
    res = _mod().analyse_h4(tmp_path)
    assert res["delta"] < 0
    assert res["arms"]["width"]["verdict"] == "not evaluable"


def test_h4_output_never_carries_the_validation_secondary(tmp_path, monkeypatch):
    """The early return exists because the first version printed validation figures
    beneath a test result."""
    import subprocess
    import sys

    reports = tmp_path / "reports" / "h1prime"
    _write_h4(reports, width={1337: 0.805, 2024: 0.81, 7: 0.803})
    done = subprocess.run([sys.executable, str(SCRIPT), "--h4"], capture_output=True,
                          text=True, cwd=tmp_path)
    assert done.returncode == 0, done.stderr
    assert "NON-INFERIOR" in done.stdout
    assert "validation" not in done.stdout.lower()
