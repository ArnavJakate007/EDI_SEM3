"""The calibration evaluator, validated on planted effects before it scores a real arm.

The decision rule is checked on errors drawn with a known relation to sigma -- honest,
overconfident, timid. The step most likely to hide a silent error is the scaling from
the model's normalised log-variance to kelvin, so a spy model emitting a known sigma
must come back out as that sigma, in kelvin, after the real inference path.
"""

from __future__ import annotations

import importlib.util
from datetime import UTC, datetime, timedelta
from pathlib import Path

import numpy as np
import pytest
import torch

from sattsr.config import NormalizationConfig
from sattsr.data.index import FrameRef
from sattsr.data.triplets import Triplet

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "calibration_eval.py"
NORM = NormalizationConfig()


def _mod():
    spec = importlib.util.spec_from_file_location("calibration_eval", SCRIPT)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _planted(scale: float, n: int = 200_000, seed: int = 0):
    """sigma spread over a realistic range; error ~ N(0, scale * sigma)."""
    rng = np.random.default_rng(seed)
    sigma = rng.uniform(0.1, 3.0, n)
    return sigma, rng.normal(0.0, 1.0, n) * sigma * scale


def test_an_honest_variance_is_calibrated():
    m = _mod()
    cal = m.calibration(*_planted(1.0))
    assert cal["z_spread"] == pytest.approx(1.0, abs=0.02)
    assert cal["calibration_error"] < 0.05
    assert m.calibrated(cal)


@pytest.mark.parametrize("scale", [1.3, 0.7])
def test_an_overconfident_or_timid_variance_is_not(scale):
    m = _mod()
    cal = m.calibration(*_planted(scale))
    assert cal["z_spread"] == pytest.approx(scale, abs=0.03)
    assert not m.calibrated(cal)


def test_the_band_edges_are_the_pre_registered_ones():
    m = _mod()
    assert (m.Z_BAND, m.ERROR_MAX_K) == ((0.90, 1.10), 0.20)
    assert m.calibrated({"z_spread": 1.09, "calibration_error": 0.19})
    assert not m.calibrated({"z_spread": 1.11, "calibration_error": 0.05})
    assert not m.calibrated({"z_spread": 1.00, "calibration_error": 0.21})


def test_replication_needs_two_of_three_seeds():
    m = _mod()
    good, bad = (
        {"z_spread": 1.0, "calibration_error": 0.1},
        {"z_spread": 1.4, "calibration_error": 0.5},
    )
    assert m.replicates([good, good, bad])
    assert not m.replicates([good, bad, bad])


class _Spy:
    """A model whose sigma, in kelvin, is known exactly: log_var is planted."""

    size_multiple = 16
    flow_source = "raft"

    def __init__(self, sigma_k: float):
        self.log_var = float(2.0 * np.log(sigma_k / NORM.data_range))

    def eval(self):
        return self

    def to(self, _device):
        return self

    def __call__(self, x0, x2, t, flow_pair=None):
        return {"pred": (x0 + x2) / 2, "log_var": torch.full_like(x0, self.log_var)}


def _triplet(tmp_path: Path, *, hole: bool = False) -> Triplet:
    base = datetime(2025, 5, 1, 12, 0, tzinfo=UTC)
    refs = []
    for i, ts in enumerate(base + timedelta(minutes=10 * k) for k in range(3)):
        a = np.full((64, 64), 250.0 + i, np.float32)
        if hole and i == 0:
            a[:8, :8] = np.nan
        p = tmp_path / f"{i}.npy"
        np.save(p, a)
        refs.append(FrameRef(ts, p, "goes19"))
    return Triplet(*refs)


def test_sigma_comes_back_in_kelvin_through_the_real_inference_path(tmp_path):
    """Normalised variance -> K^2 is multiplied by data_range^2 inside _predict; a wrong
    factor anywhere would scale every calibration number."""
    m = _mod()
    sig, err, tru, cln, rows = m.collect(
        _Spy(1.7),
        [_triplet(tmp_path)],
        device=torch.device("cpu"),
        norm=NORM,
        tile_size=64,
        tile_overlap=0,
    )
    assert np.allclose(sig, 1.7, rtol=1e-4)
    assert sig.size == (64 // m.STRIDE) ** 2


def test_collect_subsamples_and_flags_degraded_inputs(tmp_path):
    m = _mod()
    sig, err, tru, cln, rows = m.collect(
        _Spy(1.0),
        [_triplet(tmp_path, hole=True)],
        device=torch.device("cpu"),
        norm=NORM,
        tile_size=64,
        tile_overlap=0,
    )
    assert rows[0]["clean"] is False
    assert not cln.any()
    assert np.isfinite(err).all() and np.isfinite(sig).all()
