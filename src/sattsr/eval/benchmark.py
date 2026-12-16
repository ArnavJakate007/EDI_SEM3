"""Paired method comparison with intervals that respect how the data is correlated.

Two mistakes this module exists to prevent, both of which this project has already
made once:

**Treating every pixel as an independent sample.** A 210x210 frame has 44,100 pixels
and nothing like 44,100 independent observations -- neighbouring pixels sit on the same
cloud. An interval built from pixel counts is narrower than the truth by orders of
magnitude. The resampling unit here is the **block** (an ISO week, or a day), which is
the same unit the split holds out.

**Running an unpaired test on a paired design.** Every method scores the *same* scenes,
so the comparison is within-scene and must be analysed that way. An unpaired t-test on
this project's three-seed data reported p = 0.419 where the paired value was 0.036 --
a verdict of "not separable" on an effect that was separable.
"""

from __future__ import annotations

import math
from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import datetime

import numpy as np

#: Metrics where a larger number is better. Everything else is treated as lower-better,
#: so the sign of a margin always means "the first method is better".
HIGHER_IS_BETTER = frozenset({"psnr", "ssim", "fsim", "csi", "pod"})


@dataclass(frozen=True)
class Interval:
    """A point estimate with a bootstrap interval and the n it rests on."""

    estimate: float
    lo: float
    hi: float
    n_blocks: int
    n_samples: int

    @property
    def excludes_zero(self) -> bool:
        return (self.lo > 0.0 and self.hi > 0.0) or (self.lo < 0.0 and self.hi < 0.0)

    @property
    def too_few_blocks(self) -> bool:
        """Whether the interval rests on too few blocks to be read as a 95% interval.

        A percentile bootstrap over k blocks can only resolve the tails to about 1/k,
        so below 8 blocks the 2.5% quantile is being read off a handful of distinct
        resample means. The interval is still the best available summary; it is not
        a calibrated 95% interval, and a table that does not say so invites a reader
        to treat "excludes zero" as a p-value.
        """
        return self.n_blocks < 8

    def __str__(self) -> str:
        return f"{self.estimate:+.3f} [{self.lo:+.3f}, {self.hi:+.3f}]"


@dataclass
class Paired:
    """One metric's per-scene values for two methods, grouped by resampling block."""

    metric: str
    a: str
    b: str
    blocks: dict[object, list[tuple[float, float]]] = field(default_factory=dict)

    @property
    def n_samples(self) -> int:
        return sum(len(v) for v in self.blocks.values())


def block_of(stamp: datetime, block: str = "week"):
    """The resampling unit. Matches the unit the split holds out, deliberately."""
    if block not in ("day", "week"):
        raise ValueError(f"block must be 'day' or 'week', got {block!r}")
    return stamp.isocalendar()[:2] if block == "week" else stamp.date()


def pair_samples(
    samples: Iterable[dict], *, metric: str, a: str, b: str, block: str = "week"
) -> Paired:
    """Group two methods' scores on the same scene, keyed by timestamp.

    Matching is by timestamp and never by position in the list. A previous bug in this
    project paired held-out frames by position, which silently compared different
    scenes; `samples` here is a report's flat list in whatever order it was written.
    """
    by_time: dict[str, dict[str, float]] = defaultdict(dict)
    for row in samples:
        value = (row.get("metrics") or {}).get(metric)
        if value is None or not math.isfinite(float(value)):
            continue
        by_time[row["timestamp"]][row["method"]] = float(value)

    out = Paired(metric=metric, a=a, b=b)
    for stamp, methods in by_time.items():
        if a not in methods or b not in methods:
            continue  # a scene only one method scored cannot be paired
        key = block_of(datetime.fromisoformat(stamp), block)
        out.blocks.setdefault(key, []).append((methods[a], methods[b]))
    return out


def margins(paired: Paired) -> dict[object, list[float]]:
    """Per-scene margin of `a` over `b`, signed so positive always means `a` is better."""
    sign = 1.0 if paired.metric in HIGHER_IS_BETTER else -1.0
    return {key: [sign * (va - vb) for va, vb in rows] for key, rows in paired.blocks.items()}


def block_bootstrap(
    paired: Paired, *, n_resamples: int = 10_000, alpha: float = 0.05, seed: int = 1337
) -> Interval:
    """Interval on the mean paired margin, resampling whole blocks with replacement.

    Resampling blocks rather than scenes is the whole point: scenes twenty minutes
    apart are nearly the same observation, so an interval that resamples them
    independently is too narrow. With a handful of blocks the interval comes out wide,
    and that width is the honest answer rather than a problem to be resampled away.
    """
    per_block = margins(paired)
    keys = sorted(per_block)
    if len(keys) < 2:
        raise ValueError(
            f"a block bootstrap needs at least 2 blocks, got {len(keys)}; "
            "this comparison cannot carry an interval"
        )
    block_means = np.array([float(np.mean(per_block[k])) for k in keys])
    weights = np.array([len(per_block[k]) for k in keys], dtype=float)
    estimate = float(np.average(block_means, weights=weights))

    rng = np.random.default_rng(seed)
    draws = rng.integers(0, len(keys), size=(n_resamples, len(keys)))
    resampled = np.average(block_means[draws], weights=weights[draws], axis=1)
    lo, hi = np.quantile(resampled, [alpha / 2, 1 - alpha / 2])
    return Interval(estimate, float(lo), float(hi), len(keys), paired.n_samples)


def method_table(
    samples: Sequence[dict],
    *,
    metrics: Sequence[str],
    methods: Sequence[str],
    block: str = "week",
) -> dict[str, dict[str, Interval | None]]:
    """Per-method absolute scores, each with a block-bootstrap interval.

    Absolute scores get intervals too. A table of bare point estimates invites the
    reader to compare two numbers whose uncertainty is larger than their difference,
    which is how this project once read +0.08 dB as a result.
    """
    out: dict[str, dict[str, Interval | None]] = {}
    for method in methods:
        row: dict[str, Interval | None] = {}
        for metric in metrics:
            grouped: dict[object, list[float]] = {}
            for sample in samples:
                if sample["method"] != method:
                    continue
                value = (sample.get("metrics") or {}).get(metric)
                if value is None or not math.isfinite(float(value)):
                    continue
                key = block_of(datetime.fromisoformat(sample["timestamp"]), block)
                grouped.setdefault(key, []).append(float(value))
            # Bootstrapped against a constant zero, so the "margin" is the value
            # itself. The sign convention would negate it for a lower-better metric,
            # which is undone below so the table reads in the metric's own units.
            against_zero = Paired(metric=metric, a=method, b="zero")
            against_zero.blocks = {
                key: [(v, 0.0) for v in values] for key, values in grouped.items()
            }
            try:
                interval = block_bootstrap(against_zero)
            except ValueError:
                row[metric] = None
                continue
            sign = 1.0 if metric in HIGHER_IS_BETTER else -1.0
            row[metric] = Interval(
                sign * interval.estimate,
                min(sign * interval.lo, sign * interval.hi),
                max(sign * interval.lo, sign * interval.hi),
                interval.n_blocks,
                interval.n_samples,
            )
        out[method] = row
    return out


def compare(
    samples: Sequence[dict],
    *,
    metric: str,
    a: str,
    b: str,
    block: str = "week",
    n_resamples: int = 10_000,
    seed: int = 1337,
) -> Interval:
    """Convenience: pair two methods on one metric and bootstrap the margin."""
    return block_bootstrap(
        pair_samples(samples, metric=metric, a=a, b=b, block=block),
        n_resamples=n_resamples,
        seed=seed,
    )
