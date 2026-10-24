"""Scoring must not include frames the model trained on.

`evaluate` built its triplets from every cached frame with no split, so a run with
--limit 60 scored 53 triplets the model had trained on -- 88%. The baselines do not
train, so their numbers were unaffected; the model's were inflated, and every margin
over a baseline measured that way is optimistic by an unknown amount.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from sattsr.cli import build_datasets, evaluation_triplets
from sattsr.config import Config, DataConfig, ModelConfig, TrainConfig


def _config(tmp_path: Path, **train_kw) -> Config:
    cache = tmp_path / "cache"
    (cache / "goes19").mkdir(parents=True)
    base = datetime(2026, 8, 3, tzinfo=timezone.utc)
    for week in range(6):
        for i in range(10):
            ts = base + timedelta(weeks=week, minutes=10 * i)
            day = cache / "goes19" / ts.strftime("%Y%m%d")
            day.mkdir(exist_ok=True)
            rng = np.random.default_rng(week * 100 + i)
            np.save(day / f"{ts:%H%M%S}.npy",
                    (250.0 + 20 * rng.random((96, 96))).astype(np.float32))
    return Config(
        data=DataConfig(sensor="goes19", raw_root=tmp_path / "raw", cache_root=cache,
                        cadence_minutes=10.0, tolerance_minutes=2.0),
        model=ModelConfig(),
        train=TrainConfig(tile_size=64, epochs=4, **train_kw),
    )


def _keys(triplets):
    return {(t.t0.timestamp, t.t1.timestamp, t.t2.timestamp) for t in triplets}


def test_evaluation_triplets_exclude_everything_the_model_trained_on(tmp_path):
    cfg = _config(tmp_path)
    train_ds, _ = build_datasets(cfg)
    scored = evaluation_triplets(cfg)
    overlap = _keys(scored) & _keys(train_ds.triplets)
    assert not overlap, f"{len(overlap)} scored triplets were in training"


def test_evaluation_triplets_are_not_empty(tmp_path):
    cfg = _config(tmp_path)
    assert len(evaluation_triplets(cfg)) > 0


def test_evaluation_respects_week_blocking(tmp_path):
    """A scored week must never be a trained week."""
    cfg = _config(tmp_path, split_block="week")
    train_ds, _ = build_datasets(cfg)
    trained = {t.t0.timestamp.isocalendar()[:2] for t in train_ds.triplets}
    scored = {t.t0.timestamp.isocalendar()[:2] for t in evaluation_triplets(cfg)}
    assert not (trained & scored), "a trained week was scored"


def test_evaluation_can_be_asked_for_everything_explicitly(tmp_path):
    """Scoring the whole archive is sometimes wanted, but never by default."""
    cfg = _config(tmp_path)
    held = evaluation_triplets(cfg)
    everything = evaluation_triplets(cfg, held_out_only=False)
    assert len(everything) > len(held)
