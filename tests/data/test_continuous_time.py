"""Training samples at arbitrary t, not only at the midpoint.

The interpolator takes t as an input, threads it through every IFBlock as a channel,
and uses it in the linear-motion identity f_t0 = -t * flow_02. It has only ever been
trained at t = 0.5: every triplet from `build_triplets` places its target exactly
halfway, so the measured spread of t across the whole training set is 0.4979 to 0.5029.

The capability is built and never taught, which is why `densify` reaches other instants
by recursive bisection -- interpolating synthetic frames from synthetic frames -- rather
than predicting directly.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pytest

from sattsr.data.index import FrameRef
from sattsr.data.triplets import build_triplets, build_triplets_any_t


def _refs(n: int, every_min: float = 1.0) -> list[FrameRef]:
    t0 = datetime(2026, 5, 4, tzinfo=timezone.utc)
    return [
        FrameRef(t0 + timedelta(minutes=every_min * i), Path(f"f{i}.npy"), "goes19")
        for i in range(n)
    ]


def test_the_existing_builder_only_ever_produces_midpoints():
    """Characterising the defect on the real data layout, so a regression shows.

    At the project's own 10-minute cadence with a 10-minute step, every target lands
    halfway; the measured spread across the whole GOES training set is 0.4979-0.5029.
    (On a series sampled finer than the step, the tail can drift slightly as the
    nearest-frame search falls back -- that is not the configuration being trained.)
    """
    triplets = build_triplets(_refs(40, every_min=10.0), step=timedelta(minutes=10),
                              tolerance=timedelta(minutes=2))
    assert triplets
    ts = np.array([tri.t for tri in triplets])
    assert np.allclose(ts, 0.5, atol=0.01), f"spread {ts.min():.4f}-{ts.max():.4f}"


def test_arbitrary_t_builder_spans_the_interval():
    """From a 1-minute series, every interior frame is a legitimate target."""
    triplets = build_triplets_any_t(_refs(80), span=timedelta(minutes=20),
                                    tolerance=timedelta(minutes=2))
    ts = np.array([tri.t for tri in triplets])
    assert len(ts) > 50
    assert ts.min() < 0.2, f"no early targets: min t = {ts.min()}"
    assert ts.max() > 0.8, f"no late targets: max t = {ts.max()}"
    assert len(np.unique(np.round(ts, 2))) > 10, "t barely varies"


def test_every_target_lies_strictly_inside_its_own_interval():
    triplets = build_triplets_any_t(_refs(80), span=timedelta(minutes=20),
                                    tolerance=timedelta(minutes=2))
    for tri in triplets:
        assert tri.t0.timestamp < tri.t1.timestamp < tri.t2.timestamp
        assert 0.0 < tri.t < 1.0


def test_the_span_is_honoured():
    span = timedelta(minutes=20)
    triplets = build_triplets_any_t(_refs(80), span=span, tolerance=timedelta(minutes=2))
    for tri in triplets:
        assert abs((tri.span - span).total_seconds()) <= 120


def test_endpoints_are_never_used_as_targets():
    """A target equal to an endpoint is a free win the model would learn to exploit."""
    triplets = build_triplets_any_t(_refs(80), span=timedelta(minutes=20),
                                    tolerance=timedelta(minutes=2))
    for tri in triplets:
        assert tri.t1.timestamp != tri.t0.timestamp
        assert tri.t1.timestamp != tri.t2.timestamp


def test_a_series_too_sparse_for_interior_frames_yields_nothing():
    """At 10-minute spacing with a 20-minute span the only interior frame IS the
    midpoint, so an arbitrary-t builder has nothing extra to offer and says so."""
    triplets = build_triplets_any_t(_refs(40, every_min=10.0), span=timedelta(minutes=20),
                                    tolerance=timedelta(minutes=2), min_interior=2)
    assert triplets == []


def test_targets_can_be_limited_per_interval():
    """Taking every interior frame of a 1-minute series would make neighbouring
    samples nearly identical; a cap keeps the set diverse."""
    many = build_triplets_any_t(_refs(80), span=timedelta(minutes=20),
                                tolerance=timedelta(minutes=2))
    few = build_triplets_any_t(_refs(80), span=timedelta(minutes=20),
                               tolerance=timedelta(minutes=2), max_targets=3)
    assert 0 < len(few) < len(many)
