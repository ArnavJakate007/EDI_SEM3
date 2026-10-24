"""Missing pixels must reach the model the way they reach the baselines.

The first test-split evaluation compared methods that treated missing data
differently. `normalize_bt` maps NaN to 0.0 -- `bt_min`, 180 K, colder than any cloud
top -- so a region missing from ONE input reached the model as an ultra-cold cloud
appearing or vanishing between frames. Farneback fills with the field mean. On four
degraded triplets the model made 7-13 K errors where Farneback made 1-4 K, and the
pre-registered primary hypothesis was rejected on them.

On validation triplets, filling with the field mean removed every such failure and
left clean triplets untouched. These tests pin the input contract that produces that:
the model never receives the sentinel for a missing pixel, the fill is the baselines'
own rule, and the output is still masked where neither input saw anything.
"""

from __future__ import annotations

import numpy as np
import pytest
import torch

from sattsr.config import NormalizationConfig
from sattsr.data.radiometry import fill_missing, normalize_bt
from sattsr.eval.baselines import run_baseline
from sattsr.infer.recursive import predict_midframe

NORM = NormalizationConfig()


class _Spy:
    """Stands in for the interpolator and records exactly what it is given."""

    size_multiple = 16
    flow_source = "raft"

    def __init__(self):
        self.seen: list[torch.Tensor] = []

    def eval(self):
        return self

    def to(self, _device):
        return self

    def __call__(self, x0, x2, t, flow_pair=None):
        self.seen += [x0.detach().clone(), x2.detach().clone()]
        return {"pred": (x0 + x2) / 2}


def _frames(h: int = 64, w: int = 64):
    rng = np.random.default_rng(0)
    a = (250 + 20 * rng.random((h, w))).astype(np.float32)
    b = (250 + 20 * rng.random((h, w))).astype(np.float32)
    return a, b


def test_fill_missing_uses_the_frames_own_finite_mean():
    a = np.array([[260.0, np.nan], [280.0, 270.0]], np.float32)
    out = fill_missing(a)
    assert np.isfinite(out).all()
    assert out[0, 1] == pytest.approx(270.0)
    assert out[0, 0] == 260.0 and out[1, 0] == 280.0


def test_fill_missing_leaves_a_complete_frame_identical():
    a, _ = _frames()
    assert np.array_equal(fill_missing(a), a)


def test_fill_missing_leaves_an_empty_frame_empty():
    """No mean exists; inventing one would manufacture a measurement."""
    a = np.full((4, 4), np.nan, np.float32)
    assert np.isnan(fill_missing(a)).all()


def test_the_fill_is_the_baselines_own_rule():
    """Same expression as the Farneback warp's fill, so the inputs are identical."""
    a, _ = _frames()
    a[10:30, 5:25] = np.nan
    finite = np.isfinite(a)
    baseline_style = np.where(finite, a, float(a[finite].mean()))
    assert np.allclose(fill_missing(a), baseline_style, atol=1e-4)


def test_the_model_never_receives_the_180_kelvin_sentinel():
    a, b = _frames()
    b[16:48, 16:48] = np.nan                      # missing from ONE input, as on 2025-04-10
    sentinel = float(normalize_bt(np.array([np.nan], np.float32), NORM)[0])
    assert sentinel == 0.0, "precondition: NaN normalises to the 180 K floor"

    spy = _Spy()
    predict_midframe(spy, a, b, device=torch.device("cpu"), norm=NORM, tile_size=64,
                     tile_overlap=0)
    x2 = spy.seen[1].numpy()[0, 0]
    assert x2[16:48, 16:48].min() > 0.4, "the missing block reached the model as 180 K"
    expected = (np.nanmean(b) - NORM.bt_min) / NORM.data_range
    assert np.allclose(x2[16:48, 16:48], expected, atol=1e-4)


def test_complete_inputs_are_passed_through_unchanged():
    a, b = _frames()
    spy = _Spy()
    predict_midframe(spy, a, b, device=torch.device("cpu"), norm=NORM, tile_size=64,
                     tile_overlap=0)
    assert np.allclose(spy.seen[0].numpy()[0, 0], normalize_bt(a, NORM), atol=1e-6)


def test_output_is_still_masked_where_neither_input_saw_anything():
    a, b = _frames()
    a[0:8, 0:8] = np.nan
    b[0:8, 0:8] = np.nan                          # missing from BOTH
    b[30:40, 30:40] = np.nan                      # missing from one only
    out = predict_midframe(_Spy(), a, b, device=torch.device("cpu"), norm=NORM,
                           tile_size=64, tile_overlap=0)
    assert np.isnan(out[0:8, 0:8]).all()
    assert np.isfinite(out[30:40, 30:40]).all()
    assert np.isfinite(out[8:, 8:]).all()


def test_the_model_and_farneback_mask_the_same_pixels():
    """Identical scoring masks across methods, the pre-registered requirement."""
    a, b = _frames()
    a[0:8, 0:8] = np.nan
    b[0:8, 0:8] = np.nan
    b[30:40, 30:40] = np.nan
    model_out = predict_midframe(_Spy(), a, b, device=torch.device("cpu"), norm=NORM,
                                 tile_size=64, tile_overlap=0)
    fb_out = run_baseline("farneback", a, b, 0.5, data_range=NORM.data_range)
    assert np.array_equal(np.isnan(model_out), np.isnan(fb_out))
