"""Three independent splits: one to fit on, one to select on, one to report.

The two-way split this sits beside left validation doing both jobs. Every margin the
project reported was therefore measured on the frames that also chose the checkpoint,
which is optimistic in absolute terms even where the comparison between methods is
fair. A number meant as a final estimate has to come from blocks that nothing -- no
early-stopping rule, no hyper-parameter, no ablation choice -- ever looked at.
"""

from __future__ import annotations

import bisect
import csv
import hashlib
import random
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

from sattsr.data.triplets import Triplet

#: Split names, in the order a reader should think about them.
SPLIT_NAMES = ("train", "val", "test")


@dataclass(frozen=True)
class ThreeWaySplit:
    """The three splits, plus the samples the buffer deliberately threw away.

    `purged` is returned rather than silently dropped because its size is the evidence
    that the buffer did something: one that purges nothing is not protecting anything,
    and one that purges most of the archive is mis-set.
    """

    train: list[Triplet]
    val: list[Triplet]
    test: list[Triplet]
    purged: list[Triplet]
    #: Block key -> split name. Carried so independence can be asserted, and so the
    #: manifest records the assignment rather than a reader having to re-derive it.
    assignment: dict[object, str]

    def __iter__(self):
        return iter((self.train, self.val, self.test))

    def __getitem__(self, name: str) -> list[Triplet]:
        return {"train": self.train, "val": self.val,
                "test": self.test, "purged": self.purged}[name]

    @property
    def counts(self) -> dict[str, int]:
        return {name: len(self[name]) for name in (*SPLIT_NAMES, "purged")}


def block_key(stamp: datetime, block: str):
    """The independent unit a split holds out whole."""
    if block not in ("day", "week"):
        raise ValueError(f"block must be 'day' or 'week', got {block!r}")
    return stamp.isocalendar()[:2] if block == "week" else stamp.date()


def split_triplets_three_way(
    triplets: Sequence[Triplet],
    *,
    val_fraction: float = 0.15,
    test_fraction: float = 0.20,
    seed: int = 1337,
    block: str = "week",
    buffer_minutes: float = 0.0,
    order: str = "stratified",
    pinned: dict[object, str] | None = None,
) -> ThreeWaySplit:
    """Assign whole blocks to train, val and test, then purge across the boundaries.

    `order` decides how blocks become splits:

    "stratified" walks the blocks in time order, cuts them into consecutive strata,
    and deals each stratum by a seeded shuffle, so every split spans the archive's
    full date range. That is the right default *for this archive*: it holds 46
    scattered days across 20 months, one or two days per ISO week, so a purely
    chronological cut would put the entire test set in a later season and the reported
    number would measure summer-against-winter as much as generalisation.

    "chronological" gives the earliest blocks to train and the latest to test, which
    is the order a deployment faces. It is stricter and more confounded at the same
    time, so it belongs in a paper as a robustness check beside the stratified number
    rather than as a replacement for it.

    `buffer_minutes` purges any triplet whose span comes within that many minutes of a
    frame owned by a different split, so adjacent-scene dependence cannot carry
    information across a boundary.
    """
    if order not in ("stratified", "chronological", "quota"):
        raise ValueError(
            f"order must be 'stratified', 'chronological' or 'quota', got {order!r}"
        )
    if not 0.0 < val_fraction < 1.0 or not 0.0 < test_fraction < 1.0:
        raise ValueError("val_fraction and test_fraction must each be in (0, 1)")
    if val_fraction + test_fraction >= 1.0:
        raise ValueError("val_fraction + test_fraction must leave something to train on")
    if not triplets:
        return ThreeWaySplit([], [], [], [], {})

    grouped: dict[object, list[Triplet]] = {}
    for tri in triplets:
        grouped.setdefault(block_key(tri.t0.timestamp, block), []).append(tri)
    units = sorted(grouped)
    if len(units) < 3:
        raise ValueError(
            f"a three-way split needs at least 3 {block} blocks, found {len(units)}; "
            "this archive cannot support an untouched test split"
        )

    assignment = assign_blocks(units, val_fraction=val_fraction,
                               test_fraction=test_fraction, seed=seed, order=order,
                               pinned=pinned)

    # Frame-level ownership, so the buffer is checked against real observations rather
    # than against block edges. A frame used by triplets from two splits is itself the
    # leak, so the first owner wins and every triplet touching it from elsewhere is
    # purged below.
    owner: dict[datetime, str] = {}
    for tri in triplets:
        split = assignment[block_key(tri.t0.timestamp, block)]
        for ref in (tri.t0, tri.t1, tri.t2):
            owner.setdefault(ref.timestamp, split)
    by_split: dict[str, list[datetime]] = {name: [] for name in SPLIT_NAMES}
    for stamp, split in owner.items():
        by_split[split].append(stamp)
    for stamps in by_split.values():
        stamps.sort()

    buffer = timedelta(minutes=max(0.0, buffer_minutes))
    out: dict[str, list[Triplet]] = {name: [] for name in SPLIT_NAMES}
    purged: list[Triplet] = []
    for tri in triplets:
        mine = assignment[block_key(tri.t0.timestamp, block)]
        wholly_mine = all(
            owner.get(ref.timestamp, mine) == mine for ref in (tri.t0, tri.t1, tri.t2)
        )
        clear = wholly_mine and (
            buffer == timedelta(0)
            or all(
                nearest_gap(by_split[other], tri.t0.timestamp, tri.t2.timestamp) >= buffer
                for other in SPLIT_NAMES
                if other != mine
            )
        )
        (out[mine] if clear else purged).append(tri)

    return ThreeWaySplit(out["train"], out["val"], out["test"], purged, assignment)


def assign_blocks(units, *, val_fraction: float, test_fraction: float, seed: int,
                  order: str, pinned: dict[object, str] | None = None) -> dict[object, str]:
    """Block -> split name, for blocks already in chronological order.

    Public so an archive whose blocks are known before its data is -- the mesoscale
    plan -- can freeze its assignment without building a single triplet.

    `pinned` forces specific blocks to a named split before the rest are assigned --
    e.g. the one or two days an archive-wide category census found to be the only
    carriers of an otherwise-absent weather regime, which the ordinary quota draw has
    no way to know matter more than an average day. Only supported with
    `order="quota"`, since that is the only order with count-based, not
    stratum-relative, fractions -- the semantics a caller pinning specific blocks
    needs. `val_fraction`/`test_fraction` still describe the *overall* split size;
    pinned blocks count against those totals rather than adding to them.
    """
    units = list(units)
    if not pinned:
        if order == "chronological":
            return _assign_chronological(units, val_fraction, test_fraction)
        if order == "quota":
            return _assign_quota(units, val_fraction, test_fraction, seed)
        return _assign_stratified(units, val_fraction, test_fraction, seed)
    if order != "quota":
        raise ValueError(f"pinned blocks are only supported with order='quota', got {order!r}")
    unknown = set(pinned) - set(units)
    if unknown:
        raise ValueError(f"pinned block(s) not present in units: {sorted(map(str, unknown))}")
    remaining = [u for u in units if u not in pinned]
    if not remaining:
        assignment = dict(pinned)
        _ensure_all_three(assignment, units)
        return assignment

    n = len(units)
    n_test_total = max(1, round(n * test_fraction))
    n_val_total = max(1, round(n * val_fraction))
    n_test_rem = max(0, n_test_total - sum(1 for v in pinned.values() if v == "test"))
    n_val_rem = max(0, n_val_total - sum(1 for v in pinned.values() if v == "val"))
    if n_test_rem + n_val_rem >= len(remaining):
        raise ValueError(
            f"{n_test_rem} test + {n_val_rem} val of {len(remaining)} remaining blocks "
            "(after pinning) leave nothing to train on"
        )
    assignment = {**_assign_quota_counts(remaining, n_test_rem, n_val_rem, seed), **pinned}
    _ensure_all_three(assignment, units)
    return assignment


def _assign_quota(units, val_fraction, test_fraction, seed) -> dict[object, str]:
    """Exactly the requested fractions, each split spread evenly across the archive.

    `stratified` deals each 5-block stratum with a floor of one block per split, so on
    the 41-week archive any `val_fraction` from 0.05 to 0.20 gives the same 20%: the
    knob did nothing. It is kept unchanged, because every frozen 10-minute manifest was
    built with it. `quota` is what it should have been: round(n * fraction) blocks per
    split, placed by systematic sampling with a seeded phase -- every split spans the
    whole range, and the fractions mean what they say.
    """
    n = len(units)
    n_test = max(1, round(n * test_fraction))
    n_val = max(1, round(n * val_fraction))
    if n_test + n_val >= n:
        raise ValueError(
            f"{n_test} test + {n_val} val blocks of {n} leave nothing to train on"
        )
    return _assign_quota_counts(units, n_test, n_val, seed)


def _assign_quota_counts(units, n_test: int, n_val: int, seed: int) -> dict[object, str]:
    """`_assign_quota`'s systematic draw, from explicit counts rather than fractions.

    Split out so a pinned-block caller can hand it the exact remaining counts it needs
    without round-tripping through `round(n * fraction)`, which would not reliably
    reproduce those counts.
    """
    n = len(units)
    rng = random.Random(seed)
    test_idx = _systematic(n, n_test, rng)
    rest = [i for i in range(n) if i not in test_idx]
    val_idx = {rest[p] for p in _systematic(len(rest), n_val, rng)}
    assignment = {
        u: "test" if i in test_idx else "val" if i in val_idx else "train"
        for i, u in enumerate(units)
    }
    _ensure_all_three(assignment, units)
    return assignment


def _systematic(n: int, k: int, rng: random.Random) -> set[int]:
    """k distinct indices of range(n), evenly spaced: floor(phase + j * n / k).

    With k <= n the step is at least 1, so the floors are distinct and the largest is
    below n; the phase is the only randomness.
    """
    step = n / k
    phase = rng.random() * step
    return {int(phase + j * step) for j in range(k)}


def _assign_stratified(units, val_fraction, test_fraction, seed) -> dict[object, str]:
    """Deal chronologically ordered blocks so each split spans the whole archive."""
    stratum = max(3, round(1.0 / max(val_fraction, test_fraction)))
    rng = random.Random(seed)
    assignment: dict[object, str] = {}
    for start in range(0, len(units), stratum):
        chunk = list(units[start : start + stratum])
        rng.shuffle(chunk)
        if len(chunk) < 3:
            # A short tail stratum cannot carry one of each without starving train.
            assignment |= {u: "train" for u in chunk}
            continue
        n_test = min(max(1, round(len(chunk) * test_fraction)), len(chunk) - 2)
        n_val = min(max(1, round(len(chunk) * val_fraction)), len(chunk) - 1 - n_test)
        for i, unit in enumerate(chunk):
            assignment[unit] = (
                "test" if i < n_test else "val" if i < n_test + n_val else "train"
            )
    _ensure_all_three(assignment, units)
    return assignment


def _assign_chronological(units, val_fraction, test_fraction) -> dict[object, str]:
    """Earliest blocks train, latest blocks test -- the deployment-order reading."""
    n = len(units)
    n_test = min(max(1, round(n * test_fraction)), n - 2)
    n_val = min(max(1, round(n * val_fraction)), n - 1 - n_test)
    assignment = {u: "train" for u in units[: n - n_test - n_val]}
    assignment |= {u: "val" for u in units[n - n_test - n_val : n - n_test]}
    assignment |= {u: "test" for u in units[n - n_test :]}
    _ensure_all_three(assignment, units)
    return assignment


def _ensure_all_three(assignment: dict[object, str], units) -> None:
    """A split that came out empty is a silent downgrade to the two-way design."""
    missing = [name for name in SPLIT_NAMES if name not in assignment.values()]
    if missing:
        raise ValueError(
            f"split(s) {missing} came out empty from {len(units)} blocks; "
            "lower the fractions or widen the archive"
        )


def nearest_gap(stamps: list[datetime], lo: datetime, hi: datetime) -> timedelta:
    """Smallest distance from the closed interval [lo, hi] to any entry in `stamps`."""
    if not stamps:
        return timedelta.max
    best = timedelta.max
    # bisect only brackets one end, so both are probed: a frame just past `hi` is as
    # much of a leak as one just before `lo`.
    for anchor in (lo, hi):
        i = bisect.bisect_left(stamps, anchor)
        for j in (i - 1, i, i + 1):
            if 0 <= j < len(stamps):
                s = stamps[j]
                gap = timedelta(0) if lo <= s <= hi else min(abs(s - lo), abs(s - hi))
                best = min(best, gap)
    return best


def assert_independent(split: ThreeWaySplit, *, buffer_minutes: float = 0.0) -> None:
    """Raise unless no frame and no block is shared, and the buffer holds.

    Called by the manifest writer and by the evaluator, so a split cannot be used
    without this having run. The checks are deliberately redundant with the
    construction above: the point is to catch a future change to the construction.
    """
    frames = {
        name: {ref.timestamp for tri in split[name] for ref in (tri.t0, tri.t1, tri.t2)}
        for name in SPLIT_NAMES
    }
    for i, a in enumerate(SPLIT_NAMES):
        for b in SPLIT_NAMES[i + 1 :]:
            shared = frames[a] & frames[b]
            if shared:
                raise AssertionError(
                    f"{len(shared)} frame(s) appear in both {a} and {b}, "
                    f"earliest {min(shared).isoformat()}"
                )
    if buffer_minutes <= 0:
        return
    buffer = timedelta(minutes=buffer_minutes)
    ordered = {name: sorted(stamps) for name, stamps in frames.items()}
    for name in SPLIT_NAMES:
        others = [s for other in SPLIT_NAMES if other != name for s in ordered[other]]
        others.sort()
        for tri in split[name]:
            gap = nearest_gap(others, tri.t0.timestamp, tri.t2.timestamp)
            if gap < buffer:
                raise AssertionError(
                    f"a {name} triplet at {tri.t0.timestamp.isoformat()} sits "
                    f"{gap.total_seconds() / 60:.1f} min from another split, "
                    f"inside the {buffer_minutes:g} min buffer"
                )


def write_manifest(
    path: str | Path,
    split: ThreeWaySplit,
    *,
    sensor: str,
    block: str,
    order: str,
    seed: int,
    buffer_minutes: float,
    valid_fraction=None,
) -> dict[str, object]:
    """Write the split to CSV and return its provenance, including a content hash.

    The hash is what makes the test split *frozen* in any sense that matters: an
    evaluation report records it, so a number measured against a different split can
    be told apart from one measured against this split rather than assumed to match.

    `valid_fraction` is an optional callable taking a `Triplet` and returning the
    fraction of finite target pixels. It is a parameter rather than a computation here
    so writing a manifest never has to read the archive.
    """
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    assert_independent(split, buffer_minutes=buffer_minutes)

    rows: list[dict[str, object]] = []
    for name in (*SPLIT_NAMES, "purged"):
        for tri in split[name]:
            stamps = [ref.timestamp for ref in (tri.t0, tri.t1, tri.t2)]
            rows.append({
                "sample_id": sample_id(tri, sensor),
                "sensor": sensor,
                "split": name,
                "t0": stamps[0].isoformat(),
                "t1": stamps[1].isoformat(),
                "t2": stamps[2].isoformat(),
                "span_minutes": f"{tri.span.total_seconds() / 60:.4g}",
                "t": f"{tri.t:.6f}",
                "block": str(block_key(stamps[0], block)),
                "valid_fraction": (
                    "" if valid_fraction is None else f"{valid_fraction(tri):.6f}"
                ),
            })
    rows.sort(key=lambda r: (r["split"], r["t0"]))

    # LF explicitly, on every platform. The returned SHA-256 covers these bytes and is
    # recorded in evaluation reports, so a CSV written with CRLF on Windows and then
    # normalised to LF by git would hash differently after a fresh checkout -- the
    # manifest would stop identifying itself, which is its only job.
    fields = list(rows[0]) if rows else ["sample_id"]
    with out.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)

    return {
        "path": str(out),
        "sha256": manifest_hash(out),
        "sensor": sensor,
        "block": block,
        "order": order,
        "seed": seed,
        "buffer_minutes": buffer_minutes,
        "counts": split.counts,
        # Sorted by the block key itself, then stringified: sorting the strings would
        # order "(2026, 7)" before "(2026, 10)" and make the listing read as a date
        # range it is not.
        "blocks": {
            name: [
                str(k)
                for k in sorted(k for k, v in split.assignment.items() if v == name)
            ]
            for name in SPLIT_NAMES
        },
    }


def sample_id(tri: Triplet, sensor: str) -> str:
    """Stable identifier: sensor plus the three timestamps, not a row number.

    Position in a list is not an identity -- an earlier bug in this project matched
    held-out frames by position rather than timestamp -- so the id is derived from
    the observation times and nothing else.
    """
    stamps = "_".join(
        ref.timestamp.strftime("%Y%m%dT%H%M%S") for ref in (tri.t0, tri.t1, tri.t2)
    )
    return f"{sensor}:{stamps}"


def manifest_hash(path: str | Path) -> str:
    """SHA-256 of a manifest file, for recording in an evaluation report."""
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
