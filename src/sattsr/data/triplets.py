"""Construction of (t0, t1, t2) training samples and leak-free train/val splitting."""

from __future__ import annotations

import bisect
import random
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta

from sattsr.data.index import FrameRef


@dataclass(frozen=True)
class Triplet:
    """Two inputs and the real middle frame the model must reproduce."""

    t0: FrameRef
    t1: FrameRef
    t2: FrameRef

    @property
    def span(self) -> timedelta:
        """Elapsed time between the two input frames."""
        return self.t2.timestamp - self.t0.timestamp

    @property
    def t(self) -> float:
        """Normalised temporal position of the target frame, in (0, 1)."""
        total = self.span.total_seconds()
        return (self.t1.timestamp - self.t0.timestamp).total_seconds() / total


def _nearest(times: list[datetime], target: datetime, tolerance: timedelta) -> int | None:
    """Index of the entry closest to `target`, or None if none is within `tolerance`."""
    if not times:
        return None
    i = bisect.bisect_left(times, target)
    best: int | None = None
    best_gap = tolerance
    for j in (i - 1, i, i + 1):
        if 0 <= j < len(times):
            gap = abs(times[j] - target)
            if gap <= best_gap:
                best, best_gap = j, gap
    return best


def build_triplets(
    refs: Sequence[FrameRef], *, step: timedelta, tolerance: timedelta
) -> list[Triplet]:
    """Form every (t, t+step, t+2*step) triplet the series supports.

    A real archive occasionally carries two genuine granules a minute or two apart
    (an extra scan, not a corrupt retry -- both files are intact), and `tolerance`
    then lets both match the same target frame as t0. Left alone, that one target
    is scored (or trained on) twice under two near-identical inputs, silently
    double-weighting it in every aggregate. Kept here is only the candidate whose
    t0 and t2 sit closest to the ideal `t1 - step` / `t1 + step` positions, so one
    real target produces exactly one triplet.
    """
    ordered = sorted(refs, key=lambda r: r.timestamp)
    times = [r.timestamp for r in ordered]

    by_target: dict[datetime, tuple[float, Triplet]] = {}
    for i, ref in enumerate(ordered):
        mid = _nearest(times, ref.timestamp + step, tolerance)
        end = _nearest(times, ref.timestamp + 2 * step, tolerance)
        if mid is None or end is None or not (i < mid < end):
            continue
        t1 = ordered[mid]
        t2 = ordered[end]
        deviation = (
            abs((t1.timestamp - step - ref.timestamp).total_seconds())
            + abs((t2.timestamp - (t1.timestamp + step)).total_seconds())
        )
        best = by_target.get(t1.timestamp)
        if best is None or deviation < best[0]:
            by_target[t1.timestamp] = (deviation, Triplet(ref, t1, t2))
    return [deviation_triplet[1] for _, deviation_triplet in sorted(by_target.items())]


def build_triplets_multi(
    refs: Sequence[FrameRef], *, steps: Sequence[timedelta], tolerance: timedelta
) -> list[Triplet]:
    """Every triplet the series supports at each of several gap widths.

    Training on one fixed gap teaches the model one displacement regime. Widening the
    gap during training is what buys large-motion accuracy, and it does so without
    moving in-distribution scores, so a single-gap score cannot detect its absence.
    """
    seen: set[tuple[datetime, datetime, datetime]] = set()
    out: list[Triplet] = []
    for step in steps:
        for triplet in build_triplets(refs, step=step, tolerance=tolerance):
            key = (triplet.t0.timestamp, triplet.t1.timestamp, triplet.t2.timestamp)
            if key not in seen:
                seen.add(key)
                out.append(triplet)
    return out


def build_triplets_any_t(
    refs: Sequence[FrameRef],
    *,
    span: timedelta,
    tolerance: timedelta,
    min_interior: int = 1,
    max_targets: int | None = None,
    seed: int = 0,
) -> list[Triplet]:
    """Triplets whose target sits anywhere inside the interval, not only halfway.

    `build_triplets` places every target at the midpoint, so a model with a continuous
    time input only ever learns t = 0.5 and cannot be trusted at any other instant --
    which is why densification reaches other times by recursive bisection, synthesising
    frames from frames it already synthesised.

    Given a series sampled finer than `span` (1-minute mesoscale, say), every interior
    observation is a legitimate target for the same pair of endpoints, and each one
    teaches a different t. `max_targets` thins them, because neighbouring interior
    frames of a 1-minute series are nearly the same sample.
    """
    ordered = sorted(refs, key=lambda r: r.timestamp)
    times = [r.timestamp for r in ordered]
    rng = random.Random(seed)

    out: list[Triplet] = []
    for i, start in enumerate(ordered):
        end_at = _nearest(times, start.timestamp + span, tolerance)
        if end_at is None or end_at <= i + 1:
            continue
        interior = list(range(i + 1, end_at))
        if len(interior) < min_interior:
            continue
        if max_targets is not None and len(interior) > max_targets:
            interior = sorted(rng.sample(interior, max_targets))
        out.extend(Triplet(start, ordered[k], ordered[end_at]) for k in interior)
    return out


def span_bucket(span: timedelta, *, minutes: float = 1.0) -> timedelta:
    """Round a span to the nearest `minutes` so jitter does not split one gap width.

    Scan times drift by seconds, so a nominal 20-minute gap arrives as dozens of
    distinct timedeltas. Left unbucketed, a curriculum treats each as its own
    difficulty level and its first epoch can expose a single sample.
    """
    step = max(minutes, 1e-6) * 60.0
    return timedelta(seconds=round(span.total_seconds() / step) * step)


def curriculum_spans(
    *, epoch: int, epochs: int, spans: Sequence[timedelta]
) -> list[timedelta]:
    """The gap widths active at `epoch`, narrowest first, widening monotonically.

    The full set is reached by the final third of training, so the model spends real
    time on the widest gaps rather than meeting them once at the end.
    """
    ordered = sorted(set(spans))
    if len(ordered) <= 1 or epochs <= 1:
        return ordered
    reveal_by = max(1, int(epochs * 2 / 3))
    fraction = min(1.0, max(0, epoch) / reveal_by)
    count = 1 + int(fraction * (len(ordered) - 1))
    return ordered[:count]


def split_triplets(
    triplets: Sequence[Triplet],
    *,
    val_fraction: float,
    seed: int,
    block: str = "day",
) -> tuple[list[Triplet], list[Triplet]]:
    """Split by whole calendar days or whole ISO weeks, never per sample.

    Adjacent triplets share input frames, so a per-sample random split would put a
    validation target into the training set and inflate every reported metric.

    `block="week"` is the stricter unit and the one to report. Two days in the same
    week usually sit under the same synoptic system -- the same storm complex, the
    same air mass, often the same cloud field advected a few hundred kilometres --
    so a day-blocked split still credits the model for weather it has seen. ISO weeks
    are used rather than day-of-year arithmetic so a split spanning New Year behaves.
    """
    if block not in ("day", "week"):
        raise ValueError(f"block must be 'day' or 'week', got {block!r}")
    if not triplets:
        return [], []

    def key(tri: Triplet):
        stamp = tri.t0.timestamp
        return stamp.isocalendar()[:2] if block == "week" else stamp.date()

    grouped: dict[object, list[Triplet]] = {}
    for tri in triplets:
        grouped.setdefault(key(tri), []).append(tri)

    units = sorted(grouped)
    if len(units) == 1:
        return list(triplets), []

    rng = random.Random(seed)
    shuffled = list(units)
    rng.shuffle(shuffled)

    n_val = max(1, round(len(units) * val_fraction))
    n_val = min(n_val, len(units) - 1)         # always leave a training unit
    val_units = set(shuffled[:n_val])

    train = [t for u in units if u not in val_units for t in grouped[u]]
    val = [t for u in units if u in val_units for t in grouped[u]]
    return train, val
