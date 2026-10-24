"""Scoring must not include frames the model trained on, or frames that chose it.

`evaluate` built its triplets from every cached frame with no split, so a run with
--limit 60 scored 53 triplets the model had trained on -- 88%. The baselines do not
train, so their numbers were unaffected; the model's were inflated, and every margin
over a baseline measured that way is optimistic by an unknown amount.

Moving scoring to the validation split fixed the leak and left a smaller problem:
validation also picked `best.pt`, so a number from it is a fair method comparison and
an optimistic absolute at once. These tests pin the three-way contract -- `test` is
withheld from fitting and from selection, nothing else is reportable, and asking for
a split that does not exist fails instead of quietly serving another one.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest
import typer

from sattsr.cli import build_datasets, evaluation_provenance, evaluation_triplets
from sattsr.config import Config, DataConfig, ModelConfig, TrainConfig


def _config(tmp_path: Path, *, weeks: int = 6, **train_kw) -> Config:
    cache = tmp_path / "cache"
    (cache / "goes19").mkdir(parents=True)
    base = datetime(2026, 8, 3, tzinfo=timezone.utc)
    for week in range(weeks):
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
        train=TrainConfig(tile_size=64, epochs=4, split_block="week", **train_kw),
    )


def _keys(triplets):
    return {(t.t0.timestamp, t.t1.timestamp, t.t2.timestamp) for t in triplets}


def _frames(triplets):
    return {ref.timestamp for t in triplets for ref in (t.t0, t.t1, t.t2)}


def test_the_default_split_is_the_one_nothing_selected_on(tmp_path):
    cfg = _config(tmp_path)
    assert _keys(evaluation_triplets(cfg)) == _keys(evaluation_triplets(cfg, split="test"))


def test_scored_triplets_were_never_trained_on(tmp_path):
    cfg = _config(tmp_path)
    train_ds, _ = build_datasets(cfg)
    overlap = _keys(evaluation_triplets(cfg)) & _keys(train_ds.triplets)
    assert not overlap, f"{len(overlap)} scored triplets were in training"


def test_scored_triplets_share_no_frame_with_training(tmp_path):
    """The stricter check: a shared input frame leaks even with no shared sample."""
    cfg = _config(tmp_path)
    train_ds, _ = build_datasets(cfg)
    shared = _frames(evaluation_triplets(cfg)) & _frames(train_ds.triplets)
    assert not shared, f"{len(shared)} frames appear in both training and test"


def test_the_test_split_is_disjoint_from_the_split_that_chose_the_checkpoint(tmp_path):
    """The whole reason the third split exists."""
    cfg = _config(tmp_path)
    _, val_ds = build_datasets(cfg)
    shared = _frames(evaluation_triplets(cfg, split="test")) & _frames(val_ds.triplets)
    assert not shared, f"{len(shared)} frames appear in both validation and test"


def test_validation_remains_scorable_but_is_a_different_population(tmp_path):
    cfg = _config(tmp_path)
    on_val = _keys(evaluation_triplets(cfg, split="val"))
    on_test = _keys(evaluation_triplets(cfg, split="test"))
    assert on_val and on_test
    assert not on_val & on_test


def test_no_split_is_empty(tmp_path):
    cfg = _config(tmp_path)
    for split in ("train", "val", "test"):
        assert evaluation_triplets(cfg, split=split), f"{split} came out empty"


def test_scoring_everything_is_possible_but_never_the_default(tmp_path):
    cfg = _config(tmp_path)
    everything = evaluation_triplets(cfg, split="all")
    assert len(everything) > len(evaluation_triplets(cfg, split="test"))


def test_an_unknown_split_name_is_refused(tmp_path):
    with pytest.raises(ValueError, match="split must be one of"):
        evaluation_triplets(_config(tmp_path), split="holdout")


def test_asking_for_test_when_none_exists_fails_instead_of_substituting(tmp_path):
    """Serving a different population under the asked-for name is how the leak lived."""
    cfg = _config(tmp_path, test_fraction=0.0)
    with pytest.raises(typer.BadParameter, match="no test split exists"):
        evaluation_triplets(cfg, split="test")
    assert evaluation_triplets(cfg, split="val"), "validation must still be scorable"


def test_an_archive_too_small_for_three_blocks_says_so(tmp_path):
    cfg = _config(tmp_path, weeks=2)
    with pytest.raises(typer.BadParameter, match="no test split exists"):
        evaluation_triplets(cfg, split="test")


def test_provenance_identifies_the_scored_population(tmp_path):
    """A report has to be traceable to code, weights and sample list."""
    cfg = _config(tmp_path)
    ckpt = tmp_path / "fake.pt"
    ckpt.write_bytes(b"not really a checkpoint")

    test = evaluation_provenance(cfg, checkpoint=ckpt, split="test",
                                 n_scored=5, n_available=5)
    val = evaluation_provenance(cfg, checkpoint=ckpt, split="val",
                                n_scored=5, n_available=5)

    assert test["split_is_reportable"] is True
    assert val["split_is_reportable"] is False
    assert test["sample_digest"] != val["sample_digest"], "digest ignores the split"
    assert len(test["checkpoint_sha256"]) == 64
    assert test["split_counts"]["test"] > 0
    assert test["split_config"]["order"] == "stratified"


def test_provenance_records_when_a_run_was_truncated(tmp_path):
    """--limit 60 on a 468-sample split is not the same measurement."""
    cfg = _config(tmp_path)
    ckpt = tmp_path / "fake.pt"
    ckpt.write_bytes(b"x")
    full = evaluation_provenance(cfg, checkpoint=ckpt, split="test",
                                 n_scored=40, n_available=40)
    cut = evaluation_provenance(cfg, checkpoint=ckpt, split="test",
                                n_scored=10, n_available=40)
    assert full["truncated"] is False
    assert cut["truncated"] is True
