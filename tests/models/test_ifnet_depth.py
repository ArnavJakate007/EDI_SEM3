"""IFNet's depth became a knob; at its default nothing may change.

The four ResBlocks per IFBlock were hard-coded, and IFNet is 86% of the classical
model's parameters, so its capacity had never been measured. Making it configurable is
only safe if the default reproduces every checkpoint trained before the knob existed:
same tensor names, same parameter count, and -- checked once against the pre-change
code from git -- bit-identical outputs.
"""

from __future__ import annotations

import pytest
import torch

from sattsr.config import ModelConfig
from sattsr.models.ifnet import IFBlock, IFNet
from sattsr.models.interpolator import FrameInterpolator


def _n(module) -> int:
    return sum(p.numel() for p in module.parameters())


def test_the_default_depth_is_the_one_every_checkpoint_was_trained_with():
    assert ModelConfig().ifnet_blocks == 4
    assert _n(IFNet(ModelConfig(flow_source="classical"))) == 965_967


def test_the_default_keeps_every_tensor_name():
    """The body is a Sequential either way, so names are body.0..body.3 as before."""
    keys = [k for k in IFBlock(8, 64).state_dict() if k.startswith("body.")]
    assert {k.split(".")[1] for k in keys} == {"0", "1", "2", "3"}


def test_halving_depth_removes_exactly_six_resblocks():
    """Three IFBlocks, two ResBlocks each removed: the pre-registered 682,640."""
    full = FrameInterpolator(ModelConfig(flow_source="classical"))
    half = FrameInterpolator(ModelConfig(flow_source="classical", ifnet_blocks=2))
    assert _n(half) == 682_640
    assert _n(full) - _n(half) == 6 * 73_984


def test_a_shallower_ifnet_still_runs_and_keeps_its_output_shapes():
    model = FrameInterpolator(ModelConfig(flow_source="classical", ifnet_blocks=1))
    model.eval()
    i0, i2 = torch.rand(1, 1, 64, 64), torch.rand(1, 1, 64, 64)
    pair = torch.zeros(1, 4, 64, 64)
    with torch.no_grad():
        out = model(i0, i2, torch.full((1,), 0.5), flow_pair=pair)
    assert out["pred"].shape == (1, 1, 64, 64)


def test_zero_depth_is_refused():
    with pytest.raises(ValueError):
        IFBlock(8, 64, blocks=0)
    with pytest.raises(Exception):
        ModelConfig(ifnet_blocks=0)
