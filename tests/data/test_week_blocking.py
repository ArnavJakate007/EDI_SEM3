"""Splitting by calendar day leaks; whole weeks are the independent unit.

Two days in the same week usually sit under the same synoptic system -- the same
storm complex, the same air mass, often the same cloud field advected a few hundred
kilometres. A day-blocked split puts one day of a storm in training and the next in
validation, so the reported score includes credit for having seen that weather.
Holding out whole weeks is what the project's own blueprint asks for.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from sattsr.data.index import FrameRef
from sattsr.data.triplets import Triplet, split_triplets


def _triplet(day_offset: int, hour: int = 0) -> Triplet:
    t0 = datetime(2026, 1, 5, hour, tzinfo=timezone.utc) + timedelta(days=day_offset)
    refs = [FrameRef(t0 + timedelta(minutes=10 * k), Path(f"f{k}.npy"), "goes19") for k in range(3)]
    return Triplet(*refs)


def _iso_weeks(triplets) -> set[tuple[int, int]]:
    return {tri.t0.timestamp.isocalendar()[:2] for tri in triplets}


def test_no_week_appears_on_both_sides_of_the_split():
    # Eight weeks, three days in each, so a day-blocked split would almost surely
    # scatter days of the same week across both sides.
    triplets = [_triplet(w * 7 + d) for w in range(8) for d in range(3)]
    train, val = split_triplets(triplets, val_fraction=0.25, seed=0, block="week")
    assert train and val
    overlap = _iso_weeks(train) & _iso_weeks(val)
    assert not overlap, f"weeks on both sides: {sorted(overlap)}"


def test_week_blocking_keeps_every_triplet():
    triplets = [_triplet(w * 7 + d) for w in range(8) for d in range(3)]
    train, val = split_triplets(triplets, val_fraction=0.25, seed=0, block="week")
    assert len(train) + len(val) == len(triplets)


def test_week_blocking_spans_a_year_boundary_correctly():
    """ISO weeks, not day-of-year arithmetic: 29 Dec 2026 and 4 Jan 2027 differ."""
    late = datetime(2026, 12, 28, tzinfo=timezone.utc)
    triplets = []
    for k in range(14):
        t0 = late + timedelta(days=k)
        refs = [FrameRef(t0 + timedelta(minutes=10 * i), Path("f.npy"), "goes19") for i in range(3)]
        triplets.append(Triplet(*refs))
    train, val = split_triplets(triplets, val_fraction=0.5, seed=1, block="week")
    assert not (_iso_weeks(train) & _iso_weeks(val))


def test_day_blocking_remains_the_default_and_still_works():
    triplets = [_triplet(d) for d in range(10)]
    train, val = split_triplets(triplets, val_fraction=0.2, seed=0)
    assert train and val
    days_tr = {t.t0.timestamp.date() for t in train}
    days_va = {t.t0.timestamp.date() for t in val}
    assert not (days_tr & days_va)


def test_an_unknown_block_is_rejected_rather_than_silently_ignored():
    with pytest.raises(ValueError):
        split_triplets([_triplet(0)], val_fraction=0.2, seed=0, block="fortnight")


def test_week_blocking_always_leaves_a_training_week():
    triplets = [_triplet(w * 7) for w in range(2)]
    train, val = split_triplets(triplets, val_fraction=0.9, seed=0, block="week")
    assert train, "every week went to validation"
