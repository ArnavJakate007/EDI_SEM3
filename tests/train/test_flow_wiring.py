"""The training step must hand a dataset-supplied flow to the model.

Without this the dataset can compute a classical flow and the model can consume one,
but nothing joins them -- the feature would be dead code that silently trains with the
learned estimator instead, which is exactly the comparison it exists to run.
"""

from __future__ import annotations

import torch
from torch.utils.data import DataLoader, Dataset

from sattsr.config import LossConfig, ModelConfig
from sattsr.losses.composite import CompositeLoss
from sattsr.models.interpolator import build_model
from sattsr.train.loop import validate


class _Batch(Dataset):
    """Two samples carrying a flow pair, as the real dataset emits them."""

    def __init__(self, with_flow: bool, size: int = 64) -> None:
        self.with_flow = with_flow
        self.size = size

    def __len__(self) -> int:
        return 2

    def __getitem__(self, idx: int) -> dict[str, torch.Tensor]:
        g = torch.Generator().manual_seed(idx)
        item = {
            "i0": torch.rand(1, self.size, self.size, generator=g),
            "i1": torch.rand(1, self.size, self.size, generator=g),
            "i2": torch.rand(1, self.size, self.size, generator=g),
            "valid": torch.ones(1, self.size, self.size),
            "t": torch.tensor(0.5),
        }
        if self.with_flow:
            flow = torch.zeros(4, self.size, self.size)
            flow[0], flow[2] = 5.0, -5.0
            item["flow_pair"] = flow
        return item


def _model_and_loss():
    cfg = ModelConfig(
        base_channels=16,
        scales=[4, 2, 1],
        use_raft_init=True,
        flow_channels=32,
        flow_radius=2,
        flow_iters=2,
    )
    return build_model(cfg), CompositeLoss(LossConfig())


def test_training_step_forwards_a_supplied_flow_pair():
    model, criterion = _model_and_loss()
    seen: dict[str, object] = {}
    inner = model.forward

    def recording(*args, **kwargs):
        seen["flow_pair"] = kwargs.get("flow_pair")
        return inner(*args, **kwargs)

    model.forward = recording
    loader = DataLoader(_Batch(with_flow=True), batch_size=2)
    validate(model, loader, criterion, torch.device("cpu"))
    assert seen["flow_pair"] is not None, "training step dropped the dataset's flow"
    assert seen["flow_pair"].shape == (2, 4, 64, 64)


def test_training_step_works_without_a_flow_pair():
    model, criterion = _model_and_loss()
    loader = DataLoader(_Batch(with_flow=False), batch_size=2)
    stats = validate(model, loader, criterion, torch.device("cpu"))
    assert stats is not None
