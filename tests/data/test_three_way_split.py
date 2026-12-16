"""A split nothing selects on, so a reported number is not the one that was tuned.

Every margin this project has published was measured on the validation split, which
also chose `best.pt`. That is a fair comparison between methods on unseen frames and
an optimistic absolute figure at the same time. These tests pin down the third split's
guarantees: whole blocks, no shared frame, a buffer that actually purges, and a
manifest whose hash identifies it.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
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
from sattsr.data.triplets import build_triplets

_EPOCH = datetime(2025, 1, 6, tzinfo=UTC)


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
        train=out.train,
        val=out.val,
        test=out.test + out.train[:1],
        purged=out.purged,
        assignment=out.assignment,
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
        path,
        out,
        sensor="goes19",
        block="week",
        order="stratified",
        seed=1337,
        buffer_minutes=60.0,
        valid_fraction=lambda _t: 0.98,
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
    write_manifest(
        path, out, sensor="goes19", block="week", order="stratified", seed=1337, buffer_minutes=0.0
    )
    raw = path.read_bytes()
    assert b"\r\n" not in raw
    assert raw.count(b"\n") == sum(out.counts.values()) + 1


def test_manifest_refuses_to_write_a_leaking_split(tmp_path: Path):
    out = split_triplets_three_way(_triplets())
    leaked = type(out)(out.train, out.val, out.test + out.train[:1], out.purged, out.assignment)
    with pytest.raises(AssertionError):
        write_manifest(
            tmp_path / "bad.csv",
            leaked,
            sensor="goes19",
            block="week",
            order="stratified",
            seed=1,
            buffer_minutes=0.0,
        )


def test_nearest_gap_sees_frames_on_both_sides():
    """A frame just after the span leaks as much as one just before it."""
    base = datetime(2025, 5, 1, tzinfo=UTC)
    stamps = [base - timedelta(minutes=5), base + timedelta(minutes=25)]
    lo, hi = base, base + timedelta(minutes=20)
    assert nearest_gap([stamps[0]], lo, hi) == timedelta(minutes=5)
    assert nearest_gap([stamps[1]], lo, hi) == timedelta(minutes=5)
    assert nearest_gap(stamps, lo, hi) == timedelta(minutes=5)
    assert nearest_gap([base + timedelta(minutes=10)], lo, hi) == timedelta(0)


# --- quota: the order whose fractions mean what they say ------------------------------

from sattsr.data.splits import assign_blocks  # noqa: E402


@pytest.mark.parametrize("n", [10, 41, 48, 57])
def test_quota_honours_the_fractions_exactly(n):
    units = list(range(n))
    a = assign_blocks(units, val_fraction=0.2, test_fraction=0.2, seed=1337, order="quota")
    counts = {s: sum(1 for v in a.values() if v == s) for s in ("train", "val", "test")}
    assert counts["test"] == round(n * 0.2)
    assert counts["val"] == round(n * 0.2)
    assert counts["train"] == n - counts["test"] - counts["val"]


def test_quota_makes_val_fraction_a_real_knob():
    """The defect being fixed: under `stratified` 0.05-0.20 all gave the same 20%."""
    units = list(range(41))
    sizes = {
        f: sum(
            1
            for v in assign_blocks(
                units, val_fraction=f, test_fraction=0.2, seed=1337, order="quota"
            ).values()
            if v == "val"
        )
        for f in (0.05, 0.10, 0.15, 0.20)
    }
    assert sizes == {0.05: 2, 0.10: 4, 0.15: 6, 0.20: 8}
    legacy = {
        f: sum(
            1
            for v in assign_blocks(
                units, val_fraction=f, test_fraction=0.2, seed=1337, order="stratified"
            ).values()
            if v == "val"
        )
        for f in (0.05, 0.10, 0.15, 0.20)
    }
    assert len(set(legacy.values())) == 1, "precondition: stratified ignores the knob"


def test_quota_spreads_every_split_across_the_archive():
    units = list(range(48))
    a = assign_blocks(units, val_fraction=0.2, test_fraction=0.2, seed=7, order="quota")
    for split in ("train", "val", "test"):
        idx = [i for i, v in a.items() if v == split]
        assert max(idx) - min(idx) >= 48 * 0.6, f"{split} bunched: {idx}"
        gaps = [b - a_ for a_, b in zip(idx, idx[1:])]
        if split != "train":
            assert max(gaps) <= 2 * 48 / len(idx) + 1, f"{split} gaps {gaps}"


def test_quota_is_reproducible_and_seed_dependent():
    units = list(range(48))
    kw = dict(val_fraction=0.2, test_fraction=0.2, order="quota")
    assert assign_blocks(units, seed=1, **kw) == assign_blocks(units, seed=1, **kw)
    assert assign_blocks(units, seed=1, **kw) != assign_blocks(units, seed=2, **kw)


def test_quota_refuses_fractions_that_leave_nothing_to_train():
    """Four blocks at 0.4/0.4 round to 2 test + 2 val: none left to train on.
    (Five would leave one, which is legitimate -- the first draft of this test used
    five and so never exercised the refusal.)"""
    assert assign_blocks(list(range(5)), val_fraction=0.4, test_fraction=0.4, seed=1, order="quota")
    with pytest.raises(ValueError, match="nothing to train"):
        assign_blocks(list(range(4)), val_fraction=0.4, test_fraction=0.4, seed=1, order="quota")


def test_the_three_way_split_accepts_quota_end_to_end():
    out = split_triplets_three_way(
        _triplets(20), order="quota", val_fraction=0.2, test_fraction=0.2
    )
    assert_independent(out)
    assert {v for v in out.assignment.values()} == {"train", "val", "test"}


# --- pinned: forcing specific blocks to a named split ----------------------------------


def test_pinned_blocks_land_in_their_named_split():
    units = list(range(20))
    a = assign_blocks(
        units,
        val_fraction=0.2,
        test_fraction=0.2,
        seed=1337,
        order="quota",
        pinned={3: "test", 7: "val"},
    )
    assert a[3] == "test"
    assert a[7] == "val"


def test_pinned_blocks_count_against_the_overall_quota_not_on_top_of_it():
    units = list(range(20))
    a = assign_blocks(
        units, val_fraction=0.2, test_fraction=0.2, seed=1337, order="quota", pinned={3: "test"}
    )
    counts = {s: sum(1 for v in a.values() if v == s) for s in ("train", "val", "test")}
    assert counts["test"] == round(20 * 0.2)
    assert counts["val"] == round(20 * 0.2)


def test_pinned_is_a_no_op_when_empty():
    units = list(range(20))
    kw = dict(val_fraction=0.2, test_fraction=0.2, seed=1337, order="quota")
    assert (
        assign_blocks(units, pinned=None, **kw)
        == assign_blocks(units, pinned={}, **kw)
        == assign_blocks(units, **kw)
    )


def test_pinned_requires_quota_order():
    with pytest.raises(ValueError, match="only supported with order='quota'"):
        assign_blocks(
            list(range(10)),
            val_fraction=0.2,
            test_fraction=0.2,
            seed=1,
            order="stratified",
            pinned={0: "test"},
        )


def test_pinned_rejects_a_block_not_in_units():
    with pytest.raises(ValueError, match="not present in units"):
        assign_blocks(
            list(range(10)),
            val_fraction=0.2,
            test_fraction=0.2,
            seed=1,
            order="quota",
            pinned={99: "test"},
        )


def test_pinned_reproduces_through_split_triplets_three_way():
    tris = _triplets(20)
    units = sorted({block_key(t.t0.timestamp, "day") for t in tris})
    out = split_triplets_three_way(
        tris,
        block="day",
        order="quota",
        val_fraction=0.2,
        test_fraction=0.2,
        pinned={units[0]: "test"},
    )
    assert_independent(out)
    assert out.assignment[units[0]] == "test"
