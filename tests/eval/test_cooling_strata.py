"""Stratify interpolation error by cloud-top cooling rate.

Every published geostationary interpolation result is domain-aggregate. No paper
stratifies by convective activity or by cooling rate, so a method that helps only on
rapidly developing tops -- which is the interesting case and the one a forecaster
cares about -- is averaged away against clear sky that any method interpolates well.

Bands follow the convective-initiation literature rather than quantiles of whatever
happened to be sampled: Roberts & Rutledge and Mecikalski & Bedka treat 4 K/15 min as
weak growth and 8 K/15 min as vigorous, i.e. 0.27 and 0.53 K/min.
"""

from __future__ import annotations

import numpy as np
import pytest

from sattsr.eval.report import CoolingBand, cooling_band, cooling_rate


def _frames(delta_k: float, minutes: float, size: int = 32):
    """A pair whose cold core cools by `delta_k` over `minutes`."""
    a = np.full((size, size), 280.0, dtype=np.float32)
    b = a.copy()
    a[8:24, 8:24] = 240.0
    b[8:24, 8:24] = 240.0 - delta_k
    return a, b, minutes


def test_cooling_rate_is_kelvin_per_minute_over_the_cold_core():
    a, b, mins = _frames(delta_k=8.0, minutes=20.0)
    rate = cooling_rate(a, b, minutes=mins)
    assert rate == pytest.approx(0.4, abs=0.05), f"got {rate}"


def test_warming_is_reported_as_a_negative_rate():
    a, b, mins = _frames(delta_k=-6.0, minutes=20.0)
    assert cooling_rate(a, b, minutes=mins) < 0


def test_a_static_scene_has_no_cooling():
    a = np.full((32, 32), 260.0, dtype=np.float32)
    assert cooling_rate(a, a.copy(), minutes=20.0) == pytest.approx(0.0, abs=1e-6)


def test_bands_follow_the_convective_initiation_literature():
    """4 K/15 min = weak, 8 K/15 min = vigorous, per Mecikalski & Bedka."""
    assert cooling_band(0.01) is CoolingBand.STEADY
    assert cooling_band(0.35) is CoolingBand.GROWING      # between 0.27 and 0.53
    assert cooling_band(0.80) is CoolingBand.VIGOROUS     # beyond 8 K/15 min
    assert cooling_band(-0.40) is CoolingBand.DECAYING


def test_band_boundaries_are_the_published_thresholds():
    assert cooling_band(0.26) is CoolingBand.STEADY
    assert cooling_band(0.28) is CoolingBand.GROWING
    assert cooling_band(0.52) is CoolingBand.GROWING
    assert cooling_band(0.54) is CoolingBand.VIGOROUS


def test_a_nan_filled_pair_does_not_raise():
    a = np.full((16, 16), np.nan, dtype=np.float32)
    rate = cooling_rate(a, a.copy(), minutes=20.0)
    assert rate == 0.0 or np.isfinite(rate)


def test_zero_interval_does_not_divide_by_zero():
    a, b, _ = _frames(delta_k=5.0, minutes=0.0)
    assert np.isfinite(cooling_rate(a, b, minutes=0.0))


def test_aggregate_reports_metrics_per_cooling_band():
    """The band must reach the report, or it is a function nobody calls."""
    from datetime import datetime, timezone

    from sattsr.eval.events import EventCategory
    from sattsr.eval.report import SampleResult, aggregate

    t0 = datetime(2026, 1, 1, tzinfo=timezone.utc)
    results = [
        SampleResult(t0, EventCategory.CONVECTIVE, "model", {"psnr": 38.0},
                     cooling=CoolingBand.VIGOROUS),
        SampleResult(t0, EventCategory.CONVECTIVE, "farneback", {"psnr": 36.0},
                     cooling=CoolingBand.VIGOROUS),
        SampleResult(t0, EventCategory.CLEAR, "model", {"psnr": 44.0},
                     cooling=CoolingBand.STEADY),
        SampleResult(t0, EventCategory.CLEAR, "farneback", {"psnr": 44.5},
                     cooling=CoolingBand.STEADY),
    ]
    out = aggregate(results)
    assert "by_cooling" in out
    assert out["by_cooling"]["vigorous"]["model"]["psnr"] == pytest.approx(38.0)
    assert out["by_cooling"]["steady"]["farneback"]["psnr"] == pytest.approx(44.5)
    assert "cooling_counts" in out
