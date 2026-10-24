"""A split nothing selects on, so a reported number is not the one that was tuned.

Every margin this project has published was measured on the validation split, which
also chose `best.pt`. That is a fair comparison between methods on unseen frames and
an optimistic absolute figure at the same time. These tests pin down the third split's
guarantees: whole blocks, no shared frame, a buffer that actually purges, and a
manifest whose hash identifies it.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from sattsr.data.index import FrameRef
from sattsr.data.splits import (
    SPLIT_NAMES,
    assert_independent,
    block_key,
    manifest_hash,
    nearest_gap,
    sample_id,
    split_triplets_three_way,
    write_manifest,
)
from sattsr.data.triplets import Triplet, build_triplets

_EPOCH = datetime(2025, 1, 6, tzinfo=timezone.utc)


def _refs(n_days: int, per_day: int = 24, every_min: float = 10.0, stride_days: int = 7):
    """One contiguous window per block, `stride_days` apart -- the real archive layout.

    The GOES cache holds 46 scattered days over 20 months, almost all of them alone in
    their ISO week, so a fixture with contiguous days would test a shape the project
    does not have.
    """
    out = []
    for d in range(n_days):
        start = _EPOCH + timedelta(days=stride_days * d)
        for i in range(per_day):
            ts = start + timedelta(minutes=every_min * i)
            out.append(FrameRef(ts, Path(f"d{d}_{i}.npy"), "goes19"))
    return out


def _triplets(n_days: int = 12, **kw):
    return build_triplets(
        _refs(n_days, **kw),
        step=timedelta(minutes=10),
        tolerance=timedelta(minutes=2),
    )


def test_all_three_splits_are_populated():
    split = _triplets()
    out = split_triplets_three_way(split, order="stratified")
    for name in SPLIT_NAMES:
        assert out[name], f"{name} came out empty"
    assert sum(out.counts.values()) == len(split), "samples were lost"


def test_no_frame_is_shared_between_splits():
    """The check that matters: a shared *frame*, not a shared sample."""
    out = split_triplets_three_way(_triplets(), order="stratified")
    assert_independent(out)


def test_no_block_serves_two_splits():
    out = split_triplets_three_way(_triplets(), block="week", order="stratified")
    for name in SPLIT_NAMES:
        for tri in out[name]:
            assert out.assignment[block_key(tri.t0.timestamp, "week")] == name


@pytest.mark.parametrize("order", ["stratified", "chronological"])
def test_both_orders_hold_the_independence_guarantee(order):
    out = split_triplets_three_way(_triplets(16), order=order, buffer_minutes=30.0)
    assert_independent(out, buffer_minutes=30.0)


def test_stratified_spreads_every_split_across_the_archive():
    """The reason stratified is the default: a seasonal cut would confound the test."""
    out = split_triplets_three_way(_triplets(24), order="stratified")
    span = timedelta(days=7 * 24)
    for name in SPLIT_NAMES:
        stamps = [tri.t0.timestamp for tri in out[name]]
        reach = max(stamps) - min(stamps)
        assert reach > span / 2, f"{name} covers only {reach.days} d of {span.days} d"


def test_chronological_puts_the_test_set_last():
    out = split_triplets_three_way(_triplets(16), order="chronological")
    assert max(t.t2.timestamp for t in out.train) < min(t.t0.timestamp for t in out.test)
    assert max(t.t2.timestamp for t in out.val) <= min(t.t0.timestamp for t in out.test)


def test_on_this_archive_a_days_wide_buffer_is_already_a_no_op():
    """Documenting why the buffer is not what protects this dataset.

    Each block is a single contiguous window of a few hours and the next block is a
    week away, so consecutive blocks are about 6.8 days apart on their own. A buffer
    narrower than that purges nothing -- not because it is broken, but because block
    separation has already done the job. The knob exists for an archive of
    back-to-back days, where it would be the only thing standing between a training
    frame and a test frame twenty minutes later.
    """
    plain = split_triplets_three_way(_triplets(16), buffer_minutes=0.0)
    narrow = split_triplets_three_way(_triplets(16), buffer_minutes=60.0 * 24 * 3)
    assert not plain.purged
    assert not narrow.purged
    assert narrow.counts == plain.counts


def test_a_buffer_wider_than_the_block_spacing_purges_the_boundaries():
    """And when it is wide enough to bite, it bites."""
    plain = split_triplets_three_way(_triplets(16), buffer_minutes=0.0)
    wide = split_triplets_three_way(_triplets(16), buffer_minutes=60.0 * 24 * 8)
    assert wide.purged, "an 8-day buffer on 7-day-spaced blocks purged nothing"
    assert len(wide.test) < len(plain.test)


def test_a_buffer_wider_than_the_archive_is_rejected_loudly():
    """Not silently returning three empty splits."""
    out = split_triplets_three_way(_triplets(16), buffer_minutes=60.0 * 24 * 400)
    assert sum(len(out[n]) for n in SPLIT_NAMES) == 0
    assert len(out.purged) == len(_triplets(16))


def test_too_few_blocks_refuses_rather_than_improvising():
    with pytest.raises(ValueError, match="at least 3"):
        split_triplets_three_way(_triplets(2), block="week")


def test_fractions_that_leave_no_training_data_are_refused():
    with pytest.raises(ValueError, match="leave something to train on"):
        split_triplets_three_way(_triplets(), val_fraction=0.5, test_fraction=0.5)


def test_the_split_is_reproducible_from_its_seed():
    a = split_triplets_three_way(_triplets(), seed=1337)
    b = split_triplets_three_way(_triplets(), seed=1337)
    assert a.assignment == b.assignment


def test_a_different_seed_gives_a_different_assignment():
    a = split_triplets_three_way(_triplets(24), seed=1337)
    b = split_triplets_three_way(_triplets(24), seed=7)
    assert a.assignment != b.assignment


def test_assert_independent_catches_a_hand_made_leak():
    """Guard on the guard: the assertion must fail when a leak is introduced."""
    out = split_triplets_three_way(_triplets(), order="stratified")
    leaked = type(out)(
        train=out.train, val=out.val, test=out.test + out.train[:1],
        purged=out.purged, assignment=out.assignment,
    )
    with pytest.raises(AssertionError, match="appear in both"):
        assert_independent(leaked)


def test_sample_ids_are_timestamps_not_positions():
    """Matching held-out frames by position rather than timestamp was a real bug."""
    tris = _triplets()
    ids = {sample_id(t, "goes19") for t in tris}
    assert len(ids) == len(tris)
    assert all(":" in i and "T" in i for i in ids)


def test_manifest_records_every_sample_and_hashes_its_contents(tmp_path: Path):
    out = split_triplets_three_way(_triplets(16), buffer_minutes=60.0)
    path = tmp_path / "final_split_v1.csv"
    meta = write_manifest(
        path, out, sensor="goes19", block="week", order="stratified",
        seed=1337, buffer_minutes=60.0, valid_fraction=lambda _t: 0.98,
    )
    lines = path.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) - 1 == sum(out.counts.values())
    assert meta["sha256"] == manifest_hash(path)
    assert meta["counts"] == out.counts
    assert set(meta["blocks"]) == set(SPLIT_NAMES)
    header = lines[0].split(",")
    for column in ("sample_id", "sensor", "split", "t0", "t1", "t2", "valid_fraction"):
        assert column in header


def test_the_manifest_is_byte_identical_across_platforms(tmp_path: Path):
    """The hash is the manifest's identity, so CRLF must not creep into it.

    Written on Windows and normalised to LF by git, a CRLF manifest would hash
    differently after a fresh checkout and stop matching the reports that cite it.
    """
    out = split_triplets_three_way(_triplets())
    path = tmp_path / "m.csv"
    write_manifest(path, out, sensor="goes19", block="week", order="stratified",
                   seed=1337, buffer_minutes=0.0)
    raw = path.read_bytes()
    assert b"\r\n" not in raw
    assert raw.count(b"\n") == sum(out.counts.values()) + 1


def test_manifest_refuses_to_write_a_leaking_split(tmp_path: Path):
    out = split_triplets_three_way(_triplets())
    leaked = type(out)(out.train, out.val, out.test + out.train[:1],
                       out.purged, out.assignment)
    with pytest.raises(AssertionError):
        write_manifest(tmp_path / "bad.csv", leaked, sensor="goes19", block="week",
                       order="stratified", seed=1, buffer_minutes=0.0)


def test_nearest_gap_sees_frames_on_both_sides():
    """A frame just after the span leaks as much as one just before it."""
    base = datetime(2025, 5, 1, tzinfo=timezone.utc)
    stamps = [base - timedelta(minutes=5), base + timedelta(minutes=25)]
    lo, hi = base, base + timedelta(minutes=20)
    assert nearest_gap([stamps[0]], lo, hi) == timedelta(minutes=5)
    assert nearest_gap([stamps[1]], lo, hi) == timedelta(minutes=5)
    assert nearest_gap(stamps, lo, hi) == timedelta(minutes=5)
    assert nearest_gap([base + timedelta(minutes=10)], lo, hi) == timedelta(0)
