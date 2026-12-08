"""Calibration scores for a predicted per-pixel variance.

The survey literature for video frame interpolation reports no reliability diagram,
no expected calibration error and no NLL-as-calibration anywhere in the field --
uncertainty-aware interpolation exists, but nobody evaluates whether the uncertainty
is honest. These are the two numbers that make that claim checkable.
"""

from __future__ import annotations

import numpy as np
import pytest

from sattsr.infer.validation import calibration_error, reliability_bins, z_scores


def _errors(sigma: np.ndarray, seed: int = 0) -> np.ndarray:
    """Errors really drawn at the stated sigma, so the truth is calibrated."""
    return np.random.default_rng(seed).normal(0.0, sigma)


def test_a_perfectly_calibrated_prediction_scores_near_zero():
    sigma = np.repeat(np.linspace(0.5, 4.0, 40), 4000)
    err = _errors(sigma)
    assert calibration_error(reliability_bins(sigma, err)) < 0.1


def test_overconfidence_is_penalised():
    """Claiming half the error you make must score worse than claiming all of it."""
    sigma = np.repeat(np.linspace(0.5, 4.0, 40), 4000)
    err = _errors(sigma)
    honest = calibration_error(reliability_bins(sigma, err))
    cocky = calibration_error(reliability_bins(sigma * 0.5, err))
    assert cocky > honest * 5


def test_underconfidence_is_penalised_too():
    sigma = np.repeat(np.linspace(0.5, 4.0, 40), 4000)
    err = _errors(sigma)
    honest = calibration_error(reliability_bins(sigma, err))
    timid = calibration_error(reliability_bins(sigma * 2.0, err))
    assert timid > honest * 5


def test_calibration_error_weights_bins_by_population():
    """A tiny badly-calibrated bin must not dominate a large well-calibrated one."""
    big = {"predicted": 1.0, "observed": 1.0, "n": 100_000}
    small = {"predicted": 1.0, "observed": 5.0, "n": 10}
    assert calibration_error([big, small]) < 0.01


def test_calibration_error_of_no_bins_is_not_a_number():
    assert np.isnan(calibration_error([]))


def test_z_scores_have_unit_spread_when_sigma_is_honest():
    sigma = np.full(200_000, 2.0)
    z = z_scores(_errors(sigma, seed=3), sigma)
    assert abs(float(np.mean(z))) < 0.02
    assert float(np.std(z)) == pytest.approx(1.0, abs=0.02)


def test_z_scores_spread_reveals_the_direction_of_miscalibration():
    sigma = np.full(200_000, 2.0)
    err = _errors(sigma, seed=4)
    assert float(np.std(z_scores(err, sigma * 0.5))) > 1.5   # overconfident
    assert float(np.std(z_scores(err, sigma * 2.0))) < 0.75  # underconfident


def test_z_scores_ignore_non_finite_pixels():
    sigma = np.full(1000, 2.0)
    err = _errors(sigma, seed=5)
    err[:10] = np.nan
    z = z_scores(err, sigma)
    assert np.isfinite(z).all()
    assert len(z) == 990
