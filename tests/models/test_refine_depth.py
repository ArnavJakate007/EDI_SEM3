"""A configurable refinement stage, because it is the measured lever in this field.

WR-Net reports +2.31 dB PSNR on IR from its refine stage over warp-only -- the largest
single measured gain in the geostationary interpolation literature. This project's
refinement carries one ResBlock against IFNet's twelve, so it is the underpowered
component.

Depth is configurable rather than simply increased so the change can be ablated: a
reviewer will ask whether a gain came from the deeper refinement or from the flow
source, and that question needs a run, not an argument.
"""

from __future__ import annotations

import pytest
import torch

from sattsr.config import ModelConfig
from sattsr.models.interpolator import RefineNet, build_model


def test_defaults_reproduce_the_shallow_refiner_exactly():
    """Existing runs must be unchanged, so the default stays what it was."""
    assert sum(p.numel() for p in RefineNet(in_ch=6, channels=32).parameters()) == 160_289


def test_depth_and_width_both_grow_the_refiner():
    base = sum(p.numel() for p in RefineNet(in_ch=7, channels=32).parameters())
    deeper = sum(p.numel() for p in RefineNet(in_ch=7, channels=32, blocks=3).parameters())
    taller = sum(p.numel() for p in RefineNet(in_ch=7, channels=32, levels=3).parameters())
    wider = sum(p.numel() for p in RefineNet(in_ch=7, channels=48).parameters())
    assert deeper > base and taller > base and wider > base


@pytest.mark.parametrize("levels,blocks", [(2, 1), (2, 3), (3, 1), (3, 3)])
def test_every_shape_is_preserved_and_the_residual_stays_bounded(levels, blocks):
    net = RefineNet(in_ch=7, channels=32, blocks=blocks, levels=levels)
    out = net(torch.randn(2, 7, 64, 64))
    assert out.shape == (2, 1, 64, 64)
    assert float(out.abs().max()) <= 0.5, "the residual escaped its bound"
    assert torch.isfinite(out).all()


def test_gradients_reach_the_deepest_block():
    net = RefineNet(in_ch=7, channels=32, blocks=3, levels=3)
    net(torch.randn(1, 7, 64, 64)).abs().mean().backward()
    missing = [n for n, p in net.named_parameters() if p.grad is None]
    assert not missing, f"no gradient reached {missing[:4]}"


def test_refiner_sees_the_warped_pair_disagreement():
    """Same conditioning argument as the variance head: hand it the difference."""
    cfg = ModelConfig(base_channels=16, scales=[4, 2, 1], flow_channels=32,
                      flow_radius=2, flow_iters=2)
    model = build_model(cfg)
    seen: dict[str, torch.Tensor] = {}
    inner = model.refine.forward
    model.refine.forward = lambda x: (seen.__setitem__("x", x), inner(x))[1]
    out = model(torch.rand(2, 1, 64, 64), torch.rand(2, 1, 64, 64), 0.5)
    assert seen["x"].shape[1] == 7, f"refiner got {seen['x'].shape[1]} channels"
    expected = (out["warped0"] - out["warped2"]).abs()
    assert torch.allclose(seen["x"][:, 6:7], expected, atol=1e-6)


def test_refinement_depth_is_configurable_from_the_model_config():
    cfg = ModelConfig(refine_blocks=3, refine_levels=3, refine_channels=48)
    model = build_model(cfg)
    assert model.refine.blocks == 3 and model.refine.levels == 3
    shallow = build_model(ModelConfig())
    assert sum(p.numel() for p in model.refine.parameters()) > sum(
        p.numel() for p in shallow.refine.parameters()
    )
