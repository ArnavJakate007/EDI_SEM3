"""Inference must supply the flow a classical-flow model was trained to expect.

A model trained with flow_source="classical" has no flow network. If inference does
not compute the flow for it, the model runs with no flow initialisation at all --
worse than either arm of the comparison, and silently so, because nothing errors.
"""

from __future__ import annotations

import numpy as np
import torch

from sattsr.config import ModelConfig, NormalizationConfig
from sattsr.infer.recursive import predict_midframe
from sattsr.models.interpolator import build_model

NORM = NormalizationConfig(bt_min=180.0, bt_max=330.0)


def _cfg(flow_source: str) -> ModelConfig:
    return ModelConfig(
        base_channels=16,
        scales=[4, 2, 1],
        flow_source=flow_source,
        flow_channels=32,
        flow_radius=2,
        flow_iters=2,
    )


def _pair(size: int = 128) -> tuple[np.ndarray, np.ndarray]:
    rng = np.random.default_rng(0)
    field = np.cumsum(rng.random((size, size + 8)) - 0.5, axis=1) * 6.0 + 250.0
    return field[:, 8:].astype(np.float32), field[:, :size].astype(np.float32)


def test_classical_model_receives_a_flow_at_inference():
    model = build_model(_cfg("classical"))
    seen: dict[str, object] = {"flow_pair": None}
    inner = model.forward

    def recording(*args, **kwargs):
        seen["flow_pair"] = kwargs.get("flow_pair")
        return inner(*args, **kwargs)

    model.forward = recording
    i0, i2 = _pair()
    predict_midframe(model, i0, i2, norm=NORM, device=torch.device("cpu"), tile_size=64)
    assert seen["flow_pair"] is not None, "inference gave a classical model no flow"
    assert seen["flow_pair"].shape[1] == 4


def test_raft_model_is_not_handed_an_external_flow():
    model = build_model(_cfg("raft"))
    seen: dict[str, object] = {"flow_pair": "unset"}
    inner = model.forward

    def recording(*args, **kwargs):
        seen["flow_pair"] = kwargs.get("flow_pair")
        return inner(*args, **kwargs)

    model.forward = recording
    i0, i2 = _pair()
    predict_midframe(model, i0, i2, norm=NORM, device=torch.device("cpu"), tile_size=64)
    assert seen["flow_pair"] is None, "a learned-flow model was overridden"


def test_classical_inference_produces_a_sane_frame():
    model = build_model(_cfg("classical"))
    i0, i2 = _pair()
    out = predict_midframe(model, i0, i2, norm=NORM, device=torch.device("cpu"), tile_size=64)
    frame = out[0] if isinstance(out, tuple) else out
    assert frame.shape == i0.shape
    assert np.isfinite(frame).all()
    assert float(np.nanmin(frame)) >= 180.0 and float(np.nanmax(frame)) <= 330.0
