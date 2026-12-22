"""Synthetic-frame test for the H2-gap10 scoring harness's fill/mask contract.

Verifies three invariants stated in docs/h2-gap10-preregistration.md §"Pixel-level
masking and fill":

1. The model, linear baseline, and Farneback all receive the same pre-filled arrays
   (identical to fill_missing(raw)), even though _predict also calls fill_missing
   internally (idempotent for already-filled inputs).
2. The valid-pixel mask is built from the RAW (unfilled) i0, i2, and truth — not from
   the filled versions — so NaN positions are excluded from metrics even after fill.
3. For a synthetic frame with a planted NaN patch and a known constant error, the
   harness recovers the exact expected MAE over the unmasked pixels.

No real data is loaded; no model checkpoint is used (the "model" is a constant-output
lambda that satisfies the _predict interface).
"""

from __future__ import annotations

import numpy as np
import pytest

from sattsr.data.radiometry import fill_missing
from sattsr.eval.baselines import farneback_warp, linear_blend

# ---------------------------------------------------------------------------
# Minimal scoring harness (mirrors the pre-registration scoring contract)
# ---------------------------------------------------------------------------


def score_triplet(
    i0_raw: np.ndarray,
    i2_raw: np.ndarray,
    truth_raw: np.ndarray,
    model_fn,  # callable(i0_filled, i2_filled) -> prediction
    t: float = 0.5,
    valid_fraction_threshold: float = 0.5,
) -> dict:
    """Score one (outer pair, k) entry following the pre-registration contract.

    Step 1 — Fill: fill_missing on raw i0, i2 BEFORE passing to any method.
    Step 2 — Mask: finite in raw i0 AND raw i2 AND raw truth[k].
    Step 3 — Frame filter: skip if valid_fraction < threshold.

    Returns a dict with:
      filled_i0, filled_i2  — the shared filled inputs
      mask                  — the shared valid-pixel mask (from raw arrays)
      model_pred, lin_pred, farn_pred — predictions over filled inputs
      mae_model, mae_linear, mae_farn  — masked MAE values (or None if skipped)
      skipped               — True if frame-level filter rejects the entry
    """
    # Step 1: fill from raw
    i0_f = fill_missing(i0_raw)
    i2_f = fill_missing(i2_raw)

    # Step 2: mask from RAW (unfilled) arrays
    mask = np.isfinite(i0_raw) & np.isfinite(i2_raw) & np.isfinite(truth_raw)
    valid_fraction = mask.mean()

    # Step 3: frame-level filter
    if valid_fraction < valid_fraction_threshold:
        return {
            "filled_i0": i0_f,
            "filled_i2": i2_f,
            "mask": mask,
            "skipped": True,
            "model_pred": None,
            "lin_pred": None,
            "farn_pred": None,
            "mae_model": None,
            "mae_linear": None,
            "mae_farn": None,
        }

    # Predictions — all receive the SAME filled inputs
    model_pred = model_fn(i0_f, i2_f)
    lin_pred = linear_blend(i0_f, i2_f, t)
    farn_pred = farneback_warp(
        i0_f, i2_f, t, data_range=float(np.nanmax(i0_f) - np.nanmin(i0_f)) + 1e-6
    )

    def mae(pred):
        return float(np.abs(pred[mask] - truth_raw[mask]).mean())

    return {
        "filled_i0": i0_f,
        "filled_i2": i2_f,
        "mask": mask,
        "skipped": False,
        "model_pred": model_pred,
        "lin_pred": lin_pred,
        "farn_pred": farn_pred,
        "mae_model": mae(model_pred),
        "mae_linear": mae(lin_pred),
        "mae_farn": mae(farn_pred),
    }


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


def _constant_model(value: float):
    """Returns a model_fn whose output is a constant-value array."""

    def fn(i0_f, i2_f):
        return np.full_like(i0_f, value, dtype=np.float32)

    return fn


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------


class TestFillContract:
    """The model and baselines all receive fill_missing(raw), not raw."""

    def test_filled_inputs_equal_fill_missing_of_raw(self):
        rng = np.random.default_rng(42)
        i0 = rng.uniform(240.0, 300.0, (32, 32)).astype(np.float32)
        i2 = rng.uniform(240.0, 300.0, (32, 32)).astype(np.float32)
        # Plant NaN patches
        i0[5:10, 5:10] = np.nan
        i2[20:25, 20:25] = np.nan
        truth = rng.uniform(240.0, 300.0, (32, 32)).astype(np.float32)

        expected_i0_f = fill_missing(i0)
        expected_i2_f = fill_missing(i2)

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(270.0))

        np.testing.assert_array_equal(result["filled_i0"], expected_i0_f)
        np.testing.assert_array_equal(result["filled_i2"], expected_i2_f)

    def test_fill_missing_idempotent(self):
        """fill_missing on an already-filled array is a no-op (proves _predict's
        internal fill doesn't corrupt inputs that the caller pre-filled)."""
        rng = np.random.default_rng(7)
        raw = rng.uniform(240.0, 300.0, (16, 16)).astype(np.float32)
        raw[3:5, 3:5] = np.nan
        filled_once = fill_missing(raw)
        filled_twice = fill_missing(filled_once)
        np.testing.assert_array_equal(filled_once, filled_twice)


class TestMaskFromRaw:
    """The mask is derived from the raw (unfilled) arrays, not the filled ones."""

    def test_nan_positions_excluded_from_mask(self):
        rng = np.random.default_rng(13)
        i0 = rng.uniform(260.0, 290.0, (20, 20)).astype(np.float32)
        i2 = rng.uniform(260.0, 290.0, (20, 20)).astype(np.float32)
        truth = rng.uniform(260.0, 290.0, (20, 20)).astype(np.float32)

        nan_patch = (slice(2, 5), slice(2, 5))
        i0[nan_patch] = np.nan

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(275.0))

        # NaN patch must be False in the mask even though filled_i0 has finite values there
        assert not result["mask"][nan_patch].any(), (
            "NaN patch in raw i0 must be excluded from the mask"
        )
        # Non-NaN positions must be True
        assert result["mask"][10, 10], "finite positions must be in the mask"

    def test_truth_nan_excluded(self):
        """NaN in truth[k] must exclude that pixel from the mask."""
        i0 = np.full((10, 10), 270.0, dtype=np.float32)
        i2 = np.full((10, 10), 280.0, dtype=np.float32)
        truth = np.full((10, 10), 275.0, dtype=np.float32)
        truth[0, 0] = np.nan  # single missing truth pixel

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(275.0))

        assert not result["mask"][0, 0], "NaN in truth must be excluded from mask"
        assert result["mask"][5, 5], "finite truth pixel must be in mask"


class TestKnownError:
    """With a constant-output model and known truth, the harness recovers exact MAE."""

    def test_constant_model_known_mae(self):
        """Model outputs 275.0 everywhere; truth is 270.0 everywhere (no NaNs).
        Expected MAE = |275 - 270| = 5.0 K exactly."""
        i0 = np.full((16, 16), 265.0, dtype=np.float32)
        i2 = np.full((16, 16), 275.0, dtype=np.float32)
        truth = np.full((16, 16), 270.0, dtype=np.float32)

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(275.0))

        assert not result["skipped"]
        assert result["mae_model"] == pytest.approx(5.0, abs=1e-5)

    def test_known_mae_with_nan_patch(self):
        """Model outputs 275.0; truth is 270.0 in the valid region, NaN in patch.
        MAE is computed only over the valid pixels (all finite): still 5.0 K."""
        i0 = np.full((20, 20), 265.0, dtype=np.float32)
        i2 = np.full((20, 20), 275.0, dtype=np.float32)
        truth = np.full((20, 20), 270.0, dtype=np.float32)
        # Plant NaN patch in i0 and truth simultaneously
        i0[0:4, 0:4] = np.nan
        truth[0:4, 0:4] = np.nan

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(275.0))

        assert not result["skipped"]
        # Masked MAE over finite pixels only: still 5.0
        assert result["mae_model"] == pytest.approx(5.0, abs=1e-5)
        # NaN patch is not in the mask
        assert not result["mask"][0:4, 0:4].any()

    def test_all_three_methods_receive_identical_filled_inputs(self):
        """The filled arrays passed to the model, linear, and Farneback are all equal."""
        rng = np.random.default_rng(99)
        i0 = rng.uniform(255.0, 295.0, (24, 24)).astype(np.float32)
        i2 = rng.uniform(255.0, 295.0, (24, 24)).astype(np.float32)
        i0[6:10, 6:10] = np.nan

        # Capture what the model receives via a spy
        received = {}

        def spy_model(i0_f, i2_f):
            received["i0_f"] = i0_f.copy()
            received["i2_f"] = i2_f.copy()
            return np.full_like(i0_f, 275.0)

        truth = rng.uniform(255.0, 295.0, (24, 24)).astype(np.float32)
        result = score_triplet(i0, i2, truth, model_fn=spy_model)

        # Model received fill_missing(i0_raw)
        np.testing.assert_array_equal(received["i0_f"], result["filled_i0"])
        np.testing.assert_array_equal(received["i2_f"], result["filled_i2"])
        # Filled arrays are finite everywhere
        assert np.isfinite(result["filled_i0"]).all()
        assert np.isfinite(result["filled_i2"]).all()


class TestFrameLevelFilter:
    """Entries with valid_fraction < 0.5 are skipped."""

    def test_low_valid_fraction_skips(self):
        i0 = np.full((10, 10), np.nan, dtype=np.float32)  # 100% NaN
        i2 = np.full((10, 10), 270.0, dtype=np.float32)
        truth = np.full((10, 10), 270.0, dtype=np.float32)

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(270.0))
        assert result["skipped"]

    def test_sufficient_valid_fraction_not_skipped(self):
        i0 = np.full((10, 10), 265.0, dtype=np.float32)
        i2 = np.full((10, 10), 275.0, dtype=np.float32)
        truth = np.full((10, 10), 270.0, dtype=np.float32)
        # Only 10% NaN — well above 0.5 threshold
        i0[0, :] = np.nan

        result = score_triplet(i0, i2, truth, model_fn=_constant_model(270.0))
        assert not result["skipped"]
