"""The variance head should be handed the warped-pair disagreement, not asked to find it.

Where the two warped neighbours disagree, the interpolation is uncertain -- that is the
natural per-pixel uncertainty signal, and every RIFE-lineage model already computes
both warped frames internally. Handing the head their difference rather than making it
subtract two nearly-identical [0,1] fields follows a lesson this project measured
directly: conditioning the inputs of a small net on differences rather than levels took
a curvature predictor from r=0.175 to r=0.238 on the same data.
"""

from __future__ import annotations

import torch

from sattsr.config import ModelConfig
from sattsr.models.interpolator import VarianceHead, build_model


def _cfg(**kw) -> ModelConfig:
    base = dict(
        base_channels=16, scales=[4, 2, 1], flow_channels=32,
        flow_radius=2, flow_iters=2, variance_head=True,
    )
    base.update(kw)
    return ModelConfig(**base)


def test_variance_head_takes_the_disagreement_channel():
    """Seven inputs now: the six it had, plus |warped0 - warped2|."""
    head = VarianceHead(in_ch=7)
    out = head(torch.randn(2, 7, 64, 64))
    assert out.shape == (2, 1, 64, 64)


def test_model_feeds_the_disagreement_to_the_variance_head():
    model = build_model(_cfg())
    seen: dict[str, torch.Tensor] = {}
    inner = model.variance.forward

    def recording(x):
        seen["x"] = x
        return inner(x)

    model.variance.forward = recording
    i0, i2 = torch.rand(2, 1, 64, 64), torch.rand(2, 1, 64, 64)
    out = model(i0, i2, 0.5)
    assert "log_var" in out
    assert seen["x"].shape[1] == 7, f"head got {seen['x'].shape[1]} channels, expected 7"
    # The last channel must be the absolute difference of the two warped views.
    expected = (out["warped0"] - out["warped2"]).abs()
    assert torch.allclose(seen["x"][:, 6:7], expected, atol=1e-6)


def test_disagreement_channel_is_non_negative_and_tracks_warp_mismatch():
    model = build_model(_cfg())
    seen: dict[str, torch.Tensor] = {}
    inner = model.variance.forward
    model.variance.forward = lambda x: (seen.__setitem__("x", x), inner(x))[1]

    same = torch.rand(1, 1, 64, 64)
    model(same, same.clone(), 0.5)
    identical = float(seen["x"][:, 6].abs().mean())

    model(torch.rand(1, 1, 64, 64), torch.rand(1, 1, 64, 64), 0.5)
    different = float(seen["x"][:, 6].abs().mean())

    assert identical >= 0.0
    assert different > identical, "disagreement channel did not grow for unlike frames"


def test_variance_still_absent_when_the_head_is_disabled():
    model = build_model(_cfg(variance_head=False))
    out = model(torch.rand(1, 1, 64, 64), torch.rand(1, 1, 64, 64), 0.5)
    assert "log_var" not in out
