"""Classical dense flow as an alternative to the learned RAFT-lite initialiser.

Two published observations say the learned flow is the weak link on geostationary
imagery -- WR-Net's TV-L1 warp-only beat a fully-learned Super SloMo variant, and this
project's own Farneback baseline beats its RAFT-lite model -- so the interpolator has
to be able to take a flow it did not estimate itself.
"""

from __future__ import annotations

import numpy as np
import pytest
import torch

from sattsr.config import ModelConfig
from sattsr.models.flow import classical_flow_pair
from sattsr.models.interpolator import build_model


def _cfg(use_raft: bool = True) -> ModelConfig:
    return ModelConfig(
        base_channels=16,
        scales=[4, 2, 1],
        use_raft_init=use_raft,
        flow_channels=32,
        flow_radius=2,
        flow_iters=2,
    )


def _translated_pair(shift: int, size: int = 64) -> tuple[np.ndarray, np.ndarray]:
    """A textured field and the same field shifted right by `shift` pixels."""
    rng = np.random.default_rng(0)
    base = rng.random((size, size + shift)).astype(np.float32)
    base = np.clip(np.cumsum(base - 0.5, axis=1) * 0.05 + 0.5, 0.0, 1.0)
    return base[:, shift:], base[:, :size]


def test_classical_flow_recovers_a_known_translation():
    """A rigid shift must come back as a near-uniform flow of that magnitude."""
    a, b = _translated_pair(shift=4)
    flow_02, flow_20 = classical_flow_pair(a, b)
    assert flow_02.shape == (2, 64, 64) and flow_20.shape == (2, 64, 64)
    # Interior only: Farneback is unreliable where the window overruns the edge.
    dx = flow_02[0, 16:48, 16:48]
    assert 2.0 < float(np.median(dx)) < 6.0, f"median dx {np.median(dx)}"
    # The reverse flow must point the other way.
    assert float(np.median(flow_20[0, 16:48, 16:48])) < 0.0


def test_classical_flow_is_zero_on_a_static_pair():
    rng = np.random.default_rng(1)
    frame = rng.random((64, 64)).astype(np.float32)
    flow_02, flow_20 = classical_flow_pair(frame, frame)
    assert float(np.abs(flow_02).max()) < 0.5
    assert float(np.abs(flow_20).max()) < 0.5


def test_external_flow_is_scaled_by_t_the_same_way_the_learned_flow_is():
    """The t-weighting is the physics of linear motion and must not depend on source."""
    model = build_model(_cfg())
    n, h, w = 2, 64, 64
    pair = torch.zeros(n, 4, h, w)
    pair[:, 0] = 8.0  # flow_02 dx
    pair[:, 2] = -8.0  # flow_20 dx
    init = model.flow_init_from_pair(pair, torch.full((n,), 0.5))
    assert init.shape == (n, 4, h, w)
    assert torch.allclose(init[:, 0], torch.full((n, h, w), -4.0))
    assert torch.allclose(init[:, 2], torch.full((n, h, w), 4.0))


def test_supplying_a_flow_pair_bypasses_the_learned_flow_network():
    """With an external flow the learned estimator must not contribute."""
    model = build_model(_cfg(use_raft=True)).eval()
    i0, i2 = torch.rand(1, 1, 64, 64), torch.rand(1, 1, 64, 64)
    pair = torch.zeros(1, 4, 64, 64)
    calls = {"n": 0}
    original = model.flow_net.forward

    def counting(*a, **k):
        calls["n"] += 1
        return original(*a, **k)

    model.flow_net.forward = counting
    with torch.no_grad():
        model(i0, i2, 0.5, flow_pair=pair)
    assert calls["n"] == 0, "learned flow ran even though a flow pair was supplied"


def test_external_flow_changes_the_prediction():
    model = build_model(_cfg(use_raft=False)).eval()
    i0, i2 = torch.rand(1, 1, 64, 64), torch.rand(1, 1, 64, 64)
    moving = torch.zeros(1, 4, 64, 64)
    moving[:, 0], moving[:, 2] = 6.0, -6.0
    with torch.no_grad():
        still = model(i0, i2, 0.5)["pred"]
        shifted = model(i0, i2, 0.5, flow_pair=moving)["pred"]
    assert not torch.allclose(still, shifted)


def test_flow_source_is_configurable():
    cfg = ModelConfig(flow_source="classical")
    assert cfg.flow_source == "classical"
    with pytest.raises(ValueError):
        ModelConfig(flow_source="nonsense")


def test_a_flat_pair_yields_exactly_zero_flow_rather_than_amplified_noise():
    """Stretching a near-constant field to the byte range invents motion."""
    frame = np.full((64, 64), 0.5, dtype=np.float32)
    frame += np.random.default_rng(2).normal(0, 1e-5, frame.shape).astype(np.float32)
    flow_02, flow_20 = classical_flow_pair(frame, frame.copy())
    assert float(np.abs(flow_02).max()) == 0.0
    assert float(np.abs(flow_20).max()) == 0.0
