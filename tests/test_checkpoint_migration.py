"""Nine checkpoints stopped loading when the refiner became configurable.

92e7ca1 turned `RefineNet`'s fixed attributes into `nn.ModuleList`s and wrapped its
single `ResBlock` in an `nn.Sequential`, renaming every refiner tensor. The runs behind
the three-seed +0.837 dB result were trained before that commit, so re-scoring them on
a clean split was impossible until the names were reconciled.

Renaming weights is only legitimate if the two modules compute the same function, so
this file keeps a frozen copy of the pre-refactor module and asserts that a migrated
checkpoint produces *bit-identical* output, not merely close output. If the configurable
builder's layout ever drifts from the fixed one at default depth, these tests fail and
the migration stops being claimed as lossless.
"""

from __future__ import annotations

import torch
from torch import Tensor, nn

from sattsr.models.blocks import ResBlock, conv_block
from sattsr.models.interpolator import _RESIDUAL_LIMIT, RefineNet
from sattsr.models.migrate import migrate_refiner_keys, needs_refiner_migration


class LegacyRefineNet(nn.Module):
    """Verbatim copy of `RefineNet` as of 92e7ca1^ -- the reference implementation.

    Frozen on purpose: it is evidence about what the old checkpoints were trained to
    compute, so it must not be refactored alongside the live module.
    """

    def __init__(self, in_ch: int, channels: int = 32) -> None:
        super().__init__()
        self.down1 = conv_block(in_ch, channels, 3, 2, 1)
        self.down2 = conv_block(channels, channels * 2, 3, 2, 1)
        self.mid = ResBlock(channels * 2)
        self.up1 = nn.ConvTranspose2d(channels * 2, channels, 4, 2, 1)
        self.act1 = nn.PReLU(channels)
        self.up2 = nn.ConvTranspose2d(channels * 2, channels, 4, 2, 1)
        self.act2 = nn.PReLU(channels)
        self.out = nn.Conv2d(channels, 1, 3, 1, 1)

    def forward(self, x: Tensor) -> Tensor:
        d1 = self.down1(x)
        m = self.mid(self.down2(d1))
        u1 = self.act1(self.up1(m))
        u2 = self.act2(self.up2(torch.cat([u1, d1], dim=1)))
        return torch.tanh(self.out(u2)) * _RESIDUAL_LIMIT


def _trained_legacy(seed: int = 0) -> LegacyRefineNet:
    """A legacy refiner with non-trivial weights, standing in for a real checkpoint.

    Freshly initialised weights would leave PReLU at its 0.25 default and the biases
    at zero, so a mapping that dropped them could still pass. A few optimiser steps
    make every tensor distinct.
    """
    torch.manual_seed(seed)
    net = LegacyRefineNet(7)
    opt = torch.optim.Adam(net.parameters(), lr=1e-2)
    x = torch.randn(2, 7, 32, 32)
    target = torch.randn(2, 1, 32, 32) * 0.1
    for _ in range(3):
        opt.zero_grad()
        torch.nn.functional.mse_loss(net(x), target).backward()
        opt.step()
    return net.eval()


def test_the_rename_is_detected_only_on_old_checkpoints():
    legacy = {f"refine.{k}": v for k, v in _trained_legacy().state_dict().items()}
    assert needs_refiner_migration(legacy)
    assert not needs_refiner_migration(migrate_refiner_keys(legacy))
    assert not needs_refiner_migration({"refine.downs.0.0.weight": torch.zeros(1)})


def test_migration_is_a_pure_rename():
    """No tensor is dropped, added, reshaped or substituted."""
    legacy = {f"refine.{k}": v for k, v in _trained_legacy().state_dict().items()}
    out = migrate_refiner_keys(legacy)
    assert len(out) == len(legacy)
    assert sorted(t.shape for t in out.values()) == sorted(t.shape for t in legacy.values())
    by_id = {id(v) for v in out.values()}
    assert by_id == {id(v) for v in legacy.values()}, "a tensor was copied or replaced"


def test_the_migrated_checkpoint_loads_without_strictness_relaxed():
    """`strict=True` is the point: a silently dropped tensor would be a wrong model."""
    legacy = _trained_legacy()
    state = {f"refine.{k}": v for k, v in legacy.state_dict().items()}
    live = RefineNet(7, channels=32, blocks=1, levels=2)
    migrated = {k[len("refine.") :]: v for k, v in migrate_refiner_keys(state).items()}
    live.load_state_dict(migrated, strict=True)


def test_old_and_new_refiners_compute_the_same_function():
    """The claim the migration rests on, measured rather than argued."""
    legacy = _trained_legacy()
    state = {f"refine.{k}": v for k, v in legacy.state_dict().items()}
    live = RefineNet(7, channels=32, blocks=1, levels=2)
    live.load_state_dict(
        {k[len("refine.") :]: v for k, v in migrate_refiner_keys(state).items()}
    )
    live.eval()

    torch.manual_seed(99)
    x = torch.randn(3, 7, 64, 64)
    with torch.no_grad():
        want, got = legacy(x), live(x)
    assert torch.equal(want, got), f"max |diff| = {(want - got).abs().max().item():.3e}"


def test_an_untrained_mapping_mistake_would_be_caught():
    """Guard on the guard: scrambling one mapped tensor must break equivalence.

    Without this, a test that only ever compares a correct mapping cannot distinguish
    'the mapping is right' from 'the output barely depends on these weights'.
    """
    legacy = _trained_legacy()
    state = {f"refine.{k}": v for k, v in legacy.state_dict().items()}
    migrated = {k[len("refine.") :]: v for k, v in migrate_refiner_keys(state).items()}
    migrated["ups.0.weight"] = migrated["ups.0.weight"].flip(0).contiguous()

    live = RefineNet(7, channels=32, blocks=1, levels=2)
    live.load_state_dict(migrated)
    live.eval()
    torch.manual_seed(99)
    x = torch.randn(1, 7, 64, 64)
    with torch.no_grad():
        assert not torch.equal(legacy(x), live(x))
