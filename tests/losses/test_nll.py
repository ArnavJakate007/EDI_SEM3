"""Gaussian NLL and the variance head that it trains."""

from __future__ import annotations

import math

import pytest
import torch

from sattsr.config import LossConfig, ModelConfig
from sattsr.losses.composite import CompositeLoss
from sattsr.losses.functional import gaussian_nll
from sattsr.models.interpolator import build_model


def test_nll_is_minimised_when_variance_matches_the_actual_error():
    """The whole point: the honest variance is the cheapest one."""
    pred = torch.zeros(1, 1, 16, 16)
    target = torch.full((1, 1, 16, 16), 0.2)          # a constant error of 0.2
    true_log_var = math.log(0.2**2)

    candidates = torch.linspace(true_log_var - 3, true_log_var + 3, 61)
    losses = [float(gaussian_nll(pred, target, torch.full_like(pred, float(c)))) for c in candidates]
    best = candidates[int(torch.tensor(losses).argmin())]
    assert best == pytest.approx(true_log_var, abs=0.12)


def test_claiming_too_much_or_too_little_uncertainty_both_cost():
    pred, target = torch.zeros(1, 1, 8, 8), torch.full((1, 1, 8, 8), 0.1)
    honest = gaussian_nll(pred, target, torch.full_like(pred, math.log(0.01)))
    overconfident = gaussian_nll(pred, target, torch.full_like(pred, math.log(0.0001)))
    underconfident = gaussian_nll(pred, target, torch.full_like(pred, math.log(1.0)))
    assert honest < overconfident
    assert honest < underconfident


def test_nll_ignores_masked_pixels():
    pred = torch.zeros(1, 1, 4, 4)
    target = torch.zeros(1, 1, 4, 4)
    target[..., 0, :] = 5.0                            # a wild row, masked out
    mask = torch.ones_like(pred)
    mask[..., 0, :] = 0.0
    log_var = torch.zeros_like(pred)
    assert float(gaussian_nll(pred, target, log_var, mask=mask)) == pytest.approx(0.0, abs=1e-6)


def test_nll_stays_finite_under_half_precision_inputs():
    """fp16 exp(-log_var) overflows; the loss computes in float32 on purpose."""
    pred = torch.zeros(1, 1, 8, 8, dtype=torch.float16)
    target = torch.full((1, 1, 8, 8), 0.5, dtype=torch.float16)
    log_var = torch.full_like(pred, -9.0)
    assert torch.isfinite(gaussian_nll(pred, target, log_var))


# ------------------------------------------------------------------ variance head


def _cfg(variance: bool) -> ModelConfig:
    return ModelConfig(base_channels=16, scales=[2, 1], use_raft_init=False, variance_head=variance)


def test_the_head_is_optional_and_small():
    plain = build_model(_cfg(False))
    with_head = build_model(_cfg(True))
    added = sum(p.numel() for p in with_head.parameters()) - sum(p.numel() for p in plain.parameters())
    assert 0 < added < 15_000, f"variance head grew to {added} parameters"


def test_only_the_configured_model_predicts_variance():
    x = torch.rand(1, 1, 32, 32)
    assert "log_var" not in build_model(_cfg(False))(x, x, 0.5)
    out = build_model(_cfg(True))(x, x, 0.5)
    assert out["log_var"].shape == out["pred"].shape


def test_log_variance_is_bounded():
    """Unbounded, NLL's cheapest early move is to claim infinite uncertainty."""
    from sattsr.models.interpolator import _LOG_VAR_MAX, _LOG_VAR_MIN

    out = build_model(_cfg(True))(torch.rand(2, 1, 32, 32), torch.rand(2, 1, 32, 32), 0.5)
    assert float(out["log_var"].min()) >= _LOG_VAR_MIN
    assert float(out["log_var"].max()) <= _LOG_VAR_MAX


# -------------------------------------------------------------------- composite


def _batch(n=1, size=32):
    return {
        "i0": torch.rand(n, 1, size, size),
        "i1": torch.rand(n, 1, size, size),
        "i2": torch.rand(n, 1, size, size),
        "t": torch.full((n,), 0.5),
    }


def test_nll_replaces_charbonnier_when_switched_on():
    model = build_model(_cfg(True))
    batch = _batch()
    out = model(batch["i0"], batch["i2"], batch["t"])

    loss = CompositeLoss(LossConfig(w_nll=1.0, w_recon=1.0))
    total, parts = loss(out, batch)
    assert "nll" in parts and "recon" not in parts
    assert torch.isfinite(total)


def test_without_the_head_the_objective_is_unchanged():
    model = build_model(_cfg(False))
    batch = _batch()
    out = model(batch["i0"], batch["i2"], batch["t"])
    _, parts = CompositeLoss(LossConfig(w_nll=1.0))(out, batch)
    assert "recon" in parts and "nll" not in parts


def test_the_variance_head_receives_gradient_from_the_nll():
    model = build_model(_cfg(True))
    batch = _batch()
    out = model(batch["i0"], batch["i2"], batch["t"])
    total, _ = CompositeLoss(LossConfig(w_nll=1.0))(out, batch)
    total.backward()
    grads = [p.grad for p in model.variance.parameters() if p.grad is not None]
    assert grads and any(float(g.abs().sum()) > 0 for g in grads)
