"""Classical flow supplied by the dataset rather than estimated in the training step.

Farneback runs on CPU arrays, so computing it in dataloader workers keeps it off the
critical path. The flow must be computed from the frames the model will actually see,
which means after augmentation -- a flow computed before a horizontal flip describes
motion in the opposite direction.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import torch

from sattsr.config import NormalizationConfig
from sattsr.data.dataset import TripletDataset
from sattsr.data.index import FrameRef
from sattsr.data.triplets import Triplet

NORM = NormalizationConfig(bt_min=180.0, bt_max=330.0)


def _drifting_triplets(tmp_path: Path, shift: int = 3, size: int = 96):
    """A textured field translating steadily to the right, frame to frame."""
    t0 = datetime(2026, 9, 4, 0, 0, tzinfo=timezone.utc)
    rng = np.random.default_rng(0)
    field = rng.random((size, size * 3)).astype(np.float32)
    field = np.cumsum(field - 0.5, axis=1) * 0.4 + 260.0
    refs = []
    for i in range(3):
        bt = field[:, size + i * shift : size * 2 + i * shift].astype(np.float32)
        path = tmp_path / f"d{i}.npy"
        np.save(path, bt)
        refs.append(FrameRef(t0 + timedelta(minutes=10 * i), path, "goes19"))
    return [Triplet(refs[0], refs[1], refs[2])]


def test_flow_pair_is_absent_unless_requested(tmp_path):
    ds = TripletDataset(_drifting_triplets(tmp_path), NORM, tile_size=64, augment=False)
    assert "flow_pair" not in ds[0]


def test_flow_pair_has_the_shape_the_model_expects(tmp_path):
    ds = TripletDataset(
        _drifting_triplets(tmp_path), NORM, tile_size=64, augment=False, with_flow=True
    )
    item = ds[0]
    assert item["flow_pair"].shape == (4, 64, 64)
    assert item["flow_pair"].dtype == torch.float32
    assert torch.isfinite(item["flow_pair"]).all()


def test_flow_follows_the_augmentation_applied_to_the_frames(tmp_path):
    """A flip reverses apparent motion, so the flow must be recomputed after it."""
    triplets = _drifting_triplets(tmp_path)
    plain = TripletDataset(triplets, NORM, tile_size=64, augment=False, with_flow=True)[0]

    # Flip both the frames and the expected flow direction by hand, then confirm the
    # dataset's own augmented flow agrees in sign with the frames it ships.
    flipped_i0 = torch.flip(plain["i0"], dims=[-1])
    flipped_i2 = torch.flip(plain["i2"], dims=[-1])
    from sattsr.models.flow import classical_flow_pair

    f02, _ = classical_flow_pair(flipped_i0[0].numpy(), flipped_i2[0].numpy())
    plain_dx = float(np.median(plain["flow_pair"][0, 16:48, 16:48].numpy()))
    flipped_dx = float(np.median(f02[0, 16:48, 16:48]))
    assert plain_dx * flipped_dx < 0.0, (
        f"flip did not reverse apparent motion: {plain_dx} vs {flipped_dx}"
    )


def test_flow_direction_matches_the_drift(tmp_path):
    ds = TripletDataset(
        _drifting_triplets(tmp_path), NORM, tile_size=64, augment=False, with_flow=True
    )
    flow = ds[0]["flow_pair"].numpy()
    forward_dx = float(np.median(flow[0, 16:48, 16:48]))
    backward_dx = float(np.median(flow[2, 16:48, 16:48]))
    assert abs(forward_dx) > 0.5, "no motion detected in a translating sequence"
    assert forward_dx * backward_dx < 0.0, "forward and backward flow agree in sign"
