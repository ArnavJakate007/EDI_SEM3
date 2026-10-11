"""Config must reach the dataset, or the new options are unreachable in a real run."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from sattsr.cli import build_datasets
from sattsr.config import Config, DataConfig, ModelConfig, TrainConfig


def _config(tmp_path: Path, **train_kw) -> Config:
    cache = tmp_path / "cache"
    (cache / "goes19").mkdir(parents=True)
    t0 = datetime(2026, 9, 4, 0, 0, tzinfo=timezone.utc)
    for i in range(30):
        ts = t0 + timedelta(minutes=10 * i)
        day = cache / "goes19" / ts.strftime("%Y%m%d")
        day.mkdir(exist_ok=True)
        rng = np.random.default_rng(i)
        np.save(day / f"{ts:%H%M%S}.npy", (250.0 + 20 * rng.random((96, 96))).astype(np.float32))
    return Config(
        data=DataConfig(
            sensor="goes19", raw_root=tmp_path / "raw", cache_root=cache,
            cadence_minutes=10.0, tolerance_minutes=2.0,
        ),
        model=ModelConfig(**train_kw.pop("model", {})),
        train=TrainConfig(tile_size=64, epochs=4, **train_kw),
    )


def test_classical_flow_source_makes_the_dataset_emit_flow(tmp_path):
    cfg = _config(tmp_path, model={"flow_source": "classical"})
    train_ds, val_ds = build_datasets(cfg)
    assert train_ds.with_flow and val_ds.with_flow
    assert "flow_pair" in train_ds[0]


def test_raft_flow_source_leaves_the_dataset_alone(tmp_path):
    cfg = _config(tmp_path)
    train_ds, _ = build_datasets(cfg)
    assert not train_ds.with_flow
    assert "flow_pair" not in train_ds[0]


def test_curriculum_gaps_build_multiple_spans(tmp_path):
    cfg = _config(tmp_path, curriculum_gaps=[10.0, 20.0])
    train_ds, _ = build_datasets(cfg)
    spans = {tr.span for tr in train_ds.triplets}
    assert spans == {timedelta(minutes=20), timedelta(minutes=40)}
    assert train_ds.curriculum
    assert train_ds.curriculum_epochs == cfg.train.epochs


def test_validation_never_uses_a_curriculum(tmp_path):
    """Validation must score the same population every epoch or the curve lies."""
    cfg = _config(tmp_path, curriculum_gaps=[10.0, 20.0])
    _, val_ds = build_datasets(cfg)
    assert not val_ds.curriculum
