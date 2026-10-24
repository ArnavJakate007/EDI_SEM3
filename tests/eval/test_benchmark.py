"""Intervals must respect how satellite frames are correlated, and pairing must hold.

Two failures this project has already produced once each:

  * an unpaired t-test on a paired design, reporting p = 0.419 where paired gave 0.036;
  * matching held-out frames by position rather than timestamp.

So these tests check the pairing is by timestamp, that the resampling unit is the block
and not the pixel or the scene, and that a correlated dataset yields a *wider* interval
than the same number of independent observations would.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import numpy as np
import pytest

from sattsr.eval.benchmark import (
    HIGHER_IS_BETTER,
    block_bootstrap,
    block_of,
    compare,
    margins,
    method_table,
    pair_samples,
)

_START = datetime(2025, 3, 3, tzinfo=timezone.utc)


def _samples(n_blocks=6, per_block=8, margin=1.0, noise=0.1, seed=0, metric="psnr"):
    """Paired scores where `model` beats `farneback` by `margin` on average."""
    rng = np.random.default_rng(seed)
    out = []
    for b in range(n_blocks):
        for i in range(per_block):
            stamp = (_START + timedelta(weeks=b, minutes=20 * i)).isoformat()
            base = 40.0 + rng.normal(0, noise)
            out.append({"timestamp": stamp, "method": "farneback",
                        "metrics": {metric: base}})
            out.append({"timestamp": stamp, "method": "model",
                        "metrics": {metric: base + margin + rng.normal(0, noise)}})
    return out


def test_pairing_is_by_timestamp_not_position():
    """Shuffling the rows must not change the comparison."""
    rows = _samples()
    straight = compare(rows, metric="psnr", a="model", b="farneback")
    shuffled = list(rows)
    np.random.default_rng(1).shuffle(shuffled)
    scrambled = compare(shuffled, metric="psnr", a="model", b="farneback")
    assert straight.estimate == pytest.approx(scrambled.estimate)


def test_a_scene_only_one_method_scored_is_dropped():
    rows = _samples(n_blocks=3, per_block=4)
    rows.append({"timestamp": (_START + timedelta(weeks=9)).isoformat(),
                 "method": "model", "metrics": {"psnr": 99.0}})
    paired = pair_samples(rows, metric="psnr", a="model", b="farneback")
    assert paired.n_samples == 12
    assert block_of(_START + timedelta(weeks=9)) not in paired.blocks


def test_the_margin_recovers_the_planted_effect():
    interval = compare(_samples(margin=0.84), metric="psnr", a="model", b="farneback")
    assert interval.estimate == pytest.approx(0.84, abs=0.1)
    assert interval.excludes_zero


def test_a_null_effect_does_not_exclude_zero():
    interval = compare(_samples(margin=0.0), metric="psnr", a="model", b="farneback")
    assert not interval.excludes_zero


def test_the_resampling_unit_is_the_block_not_the_scene():
    """The core claim. Correlated scenes inside a block must not buy precision.

    Both datasets hold the same number of scenes. In one, the effect varies between
    blocks and is identical within each -- exactly what a weather system does. A
    scene-level bootstrap would report the same narrow interval for both; a block
    bootstrap must report a much wider one for the correlated case.
    """
    rng = np.random.default_rng(3)
    correlated, independent = [], []
    for b in range(6):
        block_effect = rng.normal(1.0, 1.0)             # whole week shifts together
        for i in range(8):
            stamp = (_START + timedelta(weeks=b, minutes=20 * i)).isoformat()
            for rows, effect in ((correlated, block_effect),
                                 (independent, rng.normal(1.0, 1.0))):
                rows.append({"timestamp": stamp, "method": "farneback",
                             "metrics": {"psnr": 40.0}})
                rows.append({"timestamp": stamp, "method": "model",
                             "metrics": {"psnr": 40.0 + effect}})

    wide = compare(correlated, metric="psnr", a="model", b="farneback")
    narrow = compare(independent, metric="psnr", a="model", b="farneback")
    assert (wide.hi - wide.lo) > 3 * (narrow.hi - narrow.lo)


def test_fewer_than_two_blocks_refuses_to_give_an_interval():
    with pytest.raises(ValueError, match="at least 2 blocks"):
        compare(_samples(n_blocks=1), metric="psnr", a="model", b="farneback")


def test_lower_better_metrics_are_signed_so_positive_always_means_better():
    """rmse 1.2 against 1.5 is a win, and must not read as a negative margin."""
    rows = []
    for b in range(4):
        stamp = (_START + timedelta(weeks=b)).isoformat()
        rows.append({"timestamp": stamp, "method": "farneback", "metrics": {"rmse": 1.5}})
        rows.append({"timestamp": stamp, "method": "model", "metrics": {"rmse": 1.2}})
    assert "rmse" not in HIGHER_IS_BETTER
    interval = compare(rows, metric="rmse", a="model", b="farneback")
    assert interval.estimate == pytest.approx(0.3)
    per_block = margins(pair_samples(rows, metric="rmse", a="model", b="farneback"))
    assert all(m > 0 for ms in per_block.values() for m in ms)


def test_the_bootstrap_is_reproducible():
    rows = _samples()
    a = compare(rows, metric="psnr", a="model", b="farneback", seed=11)
    b = compare(rows, metric="psnr", a="model", b="farneback", seed=11)
    assert (a.lo, a.hi) == (b.lo, b.hi)


def test_non_finite_scores_are_skipped_not_propagated():
    rows = _samples(n_blocks=4)
    rows.append({"timestamp": rows[0]["timestamp"], "method": "model",
                 "metrics": {"psnr": float("nan")}})
    interval = compare(rows, metric="psnr", a="model", b="farneback")
    assert np.isfinite(interval.estimate)


def test_method_table_reports_absolute_scores_with_intervals():
    rows = _samples(metric="psnr")
    for row in rows:                       # give every row an rmse as well
        row["metrics"]["rmse"] = 1.5 if row["method"] == "farneback" else 1.2
    table = method_table(rows, metrics=["psnr", "rmse"],
                         methods=["model", "farneback"])
    assert table["model"]["psnr"].estimate > table["farneback"]["psnr"].estimate
    assert table["model"]["rmse"].estimate == pytest.approx(1.2)
    assert table["model"]["rmse"].lo <= 1.2 <= table["model"]["rmse"].hi
    assert table["model"]["psnr"].n_blocks == 6


def test_method_table_leaves_a_missing_metric_as_none():
    table = method_table(_samples(), metrics=["csi"], methods=["model"])
    assert table["model"]["csi"] is None
