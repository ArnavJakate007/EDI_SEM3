"""Scoring the model against the baselines, and writing the comparison report."""

from __future__ import annotations

import json
import math
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import Enum
from pathlib import Path
from typing import Any

import numpy as np
import torch

from sattsr.config import NormalizationConfig
from sattsr.data.index import load_cached
from sattsr.data.triplets import Triplet
from sattsr.eval.baselines import run_baseline
from sattsr.eval.events import EventCategory, EventThresholds, category_counts, classify_event
from sattsr.eval.metrics import metric_suite
from sattsr.eval.motion import motion_suite
from sattsr.eval.plots import category_rows, margin, write_category_charts
from sattsr.infer.recursive import predict_midframe
from sattsr.models.interpolator import FrameInterpolator

METRIC_KEYS: tuple[str, ...] = (
    "mse",
    "mae",
    "rmse",
    "psnr",
    "ssim",
    "fsim",
    "displacement_error",
    "csi",
    "pod",
    "far",
)

#: Unit, direction and definition for every reported metric, carried in the report
#: itself. A number without its units or its direction is not a result: "0.0054 SSIM"
#: and "1.45 K RMSE" cannot be read off a bare key name, and PSNR in particular is
#: meaningless without the data range it was computed against.
METRIC_DEFINITIONS: dict[str, dict[str, str]] = {
    "mse": {
        "unit": "K^2",
        "better": "lower",
        "definition": "Mean squared error over finite pixels.",
    },
    "mae": {
        "unit": "K",
        "better": "lower",
        "definition": "Mean absolute error over finite pixels.",
    },
    "rmse": {"unit": "K", "better": "lower", "definition": "sqrt(mse)."},
    "psnr": {
        "unit": "dB",
        "better": "higher",
        "definition": "10*log10(data_range^2 / mse), data_range = bt_max - bt_min "
        "from the config's normalisation (150 K by default). Not "
        "comparable with a PSNR computed against another range.",
    },
    "ssim": {
        "unit": "dimensionless",
        "better": "higher",
        "definition": "Structural similarity, Gaussian window, same data_range.",
    },
    "fsim": {
        "unit": "dimensionless",
        "better": "higher",
        "definition": "Feature similarity from phase congruency and gradient magnitude.",
    },
    "displacement_error": {
        "unit": "pixels",
        "better": "lower",
        "definition": "Mean magnitude of the difference between "
        "predicted and observed Farneback flow.",
    },
    "csi": {
        "unit": "dimensionless",
        "better": "higher",
        "definition": "Critical success index on the cold-cloud mask: "
        "hits / (hits + misses + false alarms).",
    },
    "pod": {
        "unit": "dimensionless",
        "better": "higher",
        "definition": "Probability of detection on the cold-cloud mask.",
    },
    "far": {
        "unit": "dimensionless",
        "better": "lower",
        "definition": "False alarm ratio on the cold-cloud mask.",
    },
}

CATEGORY_DISCLAIMER = (
    "Event categories are assigned by a documented heuristic on brightness temperature "
    "and inter-frame flow vorticity, not by a validated meteorological classifier. They "
    "exist so convective and cyclonic performance is reported separately rather than "
    "averaged away."
)

DEFAULT_METHODS: tuple[str, ...] = ("model", "linear", "farneback")
#: "tvl1" is deliberately NOT in DEFAULT_METHODS: it must be requested explicitly via
#: --methods, so adding it cannot silently change the cost or output of any existing
#: or future unflagged `evaluate` call.
_BASELINE_NAMES = frozenset({"linear", "farneback", "tvl1"})
#: Every name `--methods` may ever accept, default or not. The CLI validates against
#: this (not DEFAULT_METHODS) so a registered-but-non-default baseline like "tvl1" can
#: actually be requested -- a real gap found 2026-10-26: the CLI's own check used to
#: reject "tvl1" before it reached this module's evaluator, which does recognise it.
KNOWN_METHODS: frozenset[str] = frozenset({"model"}) | _BASELINE_NAMES


#: Cloud-top cooling thresholds from the convective-initiation literature, converted
#: from the per-15-minute form it is published in. Mecikalski & Bedka (2006) and
#: Roberts & Rutledge treat 4 K/15 min as weak growth and 8 K/15 min as vigorous.
_GROWING_K_PER_MIN = 4.0 / 15.0  # 0.267
_VIGOROUS_K_PER_MIN = 8.0 / 15.0  # 0.533
#: Below this the scene is neither growing nor decaying in any meaningful sense.
_STEADY_K_PER_MIN = 0.05
#: Only the coldest tops carry a growth signal; warmer pixels dilute it with surface.
_CORE_PERCENTILE = 5.0


class CoolingBand(str, Enum):
    """How fast the cold core is changing, in the bands the CI literature uses."""

    DECAYING = "decaying"
    STEADY = "steady"
    GROWING = "growing"
    VIGOROUS = "vigorous"


def cooling_rate(i0: np.ndarray, i2: np.ndarray, *, minutes: float) -> float:
    """Cold-core cooling in K/min between two frames; positive means cooling.

    Measured on the coldest few percent of each frame rather than the whole scene,
    because a growing tower occupies a small fraction of the pixels and its signal
    vanishes into the surface background when averaged over everything.
    """
    if minutes <= 0:
        return 0.0
    a, b = np.asarray(i0, dtype=np.float64), np.asarray(i2, dtype=np.float64)
    fa, fb = a[np.isfinite(a)], b[np.isfinite(b)]
    if fa.size == 0 or fb.size == 0:
        return 0.0
    core_a = float(np.percentile(fa, _CORE_PERCENTILE))
    core_b = float(np.percentile(fb, _CORE_PERCENTILE))
    return (core_a - core_b) / minutes


def cooling_band(rate: float) -> CoolingBand:
    """Bucket a cooling rate into the published bands."""
    if not np.isfinite(rate) or abs(rate) < _STEADY_K_PER_MIN:
        return CoolingBand.STEADY
    if rate < 0:
        return CoolingBand.DECAYING
    if rate >= _VIGOROUS_K_PER_MIN:
        return CoolingBand.VIGOROUS
    if rate >= _GROWING_K_PER_MIN:
        return CoolingBand.GROWING
    return CoolingBand.STEADY


@dataclass(frozen=True)
class SampleResult:
    """One method's score on one triplet."""

    timestamp: datetime
    category: EventCategory
    method: str
    metrics: dict[str, float]
    #: How fast the cold core was changing over this interval. Defaulted so older
    #: callers keep working; the evaluation loop always supplies it.
    cooling: CoolingBand = CoolingBand.STEADY


def _clean(value: float | None) -> float | None:
    """JSON has no NaN or Infinity literals; browsers reject them."""
    if value is None:
        return None
    return float(value) if math.isfinite(float(value)) else None


def _subsample(triplets: Sequence[Triplet], limit: int | None) -> list[Triplet]:
    """Take `limit` triplets spread EVENLY across the series, not the first N.

    A contiguous prefix is one weather situation over a few hours, so it collapses the
    event breakdown: a 12-triplet prefix of this archive scored 12 stratiform and zero
    convective, clear or cyclonic, which makes the per-category comparison vacuous.
    Even spacing samples the whole time range, so the categories populate in roughly
    the proportion the archive actually contains.
    """
    ordered = sorted(triplets, key=lambda t: t.t1.timestamp)
    if limit is None or limit >= len(ordered):
        return ordered
    if limit <= 0:
        return []
    step = len(ordered) / limit
    return [ordered[min(len(ordered) - 1, int(i * step))] for i in range(limit)]


def evaluate_triplets(
    model: FrameInterpolator,
    triplets: Sequence[Triplet],
    *,
    device: torch.device,
    norm: NormalizationConfig,
    tile_size: int = 256,
    tile_overlap: int = 32,
    methods: Sequence[str] = DEFAULT_METHODS,
    limit: int | None = None,
    thresholds: EventThresholds = EventThresholds(),
    progress: bool = False,
) -> list[SampleResult]:
    """Score every requested method against the real middle frame of each triplet."""
    unknown = [m for m in methods if m != "model" and m not in _BASELINE_NAMES]
    if unknown:
        raise KeyError(f"unknown evaluation method(s): {unknown}")

    items: Sequence[Triplet] = _subsample(triplets, limit)
    iterator: Any = items
    if progress:
        from tqdm import tqdm

        iterator = tqdm(list(items), desc="evaluating")

    results: list[SampleResult] = []
    for triplet in iterator:
        i0 = load_cached(triplet.t0)
        truth = load_cached(triplet.t1)
        i2 = load_cached(triplet.t2)
        category = classify_event(
            np.stack([i0, truth, i2]), data_range=norm.data_range, thresholds=thresholds
        )
        span_min = (triplet.t2.timestamp - triplet.t0.timestamp).total_seconds() / 60.0
        band = cooling_band(cooling_rate(i0, i2, minutes=span_min))

        for method in methods:
            if method == "model":
                pred = predict_midframe(
                    model,
                    i0,
                    i2,
                    device=device,
                    norm=norm,
                    tile_size=tile_size,
                    tile_overlap=tile_overlap,
                    t=float(triplet.t),
                )
            else:
                pred = run_baseline(method, i0, i2, float(triplet.t), data_range=norm.data_range)

            metrics = metric_suite(pred, truth, data_range=norm.data_range)
            metrics.update(motion_suite(i0, pred, truth, data_range=norm.data_range))
            results.append(SampleResult(triplet.t1.timestamp, category, method, metrics, band))
    return results


def _mean(values: list[float]) -> float:
    finite = [v for v in values if v is not None and math.isfinite(v)]
    return float(np.mean(finite)) if finite else float("nan")


def _summarise(results: Sequence[SampleResult]) -> dict[str, dict[str, float]]:
    buckets: dict[str, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    for r in results:
        for key, value in r.metrics.items():
            buckets[r.method][key].append(value)
    return {
        method: {key: _mean(values) for key, values in metrics.items()}
        for method, metrics in buckets.items()
    }


def aggregate(results: Sequence[SampleResult]) -> dict[str, Any]:
    """Mean of every metric, overall and per event category."""
    if not results:
        return {
            "n_samples": 0,
            "methods": [],
            "counts": category_counts([]),
            "overall": {},
            "by_category": {},
            "by_cooling": {},
            "cooling_counts": {},
        }

    per_timestamp: dict[datetime, EventCategory] = {r.timestamp: r.category for r in results}
    by_category: dict[str, dict[str, dict[str, float]]] = {}
    for category in EventCategory:
        subset = [r for r in results if r.category == category]
        if subset:
            by_category[category.value] = _summarise(subset)

    return {
        "n_samples": len(per_timestamp),
        "methods": sorted({r.method for r in results}),
        "counts": category_counts(per_timestamp.values()),
        "overall": _summarise(results),
        "by_category": by_category,
        # Cooling-rate strata. Every published geostationary interpolation result is
        # domain-aggregate, so a method that helps only on rapidly growing tops is
        # averaged away against clear sky any method handles well.
        "by_cooling": {
            band.value: _summarise([r for r in results if r.cooling is band])
            for band in CoolingBand
            if any(r.cooling is band for r in results)
        },
        "cooling_counts": {
            band.value: len({r.timestamp for r in results if r.cooling is band})
            for band in CoolingBand
        },
    }


def _sanitise(node: Any) -> Any:
    if isinstance(node, dict):
        return {k: _sanitise(v) for k, v in node.items()}
    if isinstance(node, list):
        return [_sanitise(v) for v in node]
    if isinstance(node, bool):
        return node
    if isinstance(node, (int, float, np.floating, np.integer)):
        return _clean(float(node))
    return node


#: Metrics the model-vs-Farneback verdict is computed for. The answer is not the
#: same across them -- PSNR and MSE reward pixel-exactness, which a flow-warped copy
#: of a real frame is very good at, while FSIM weights phase/gradient structure, which
#: is what actually degrades when a warp tears a cloud field. Reporting only one would
#: pick the conclusion.
VERDICT_METRICS = ("psnr", "ssim", "mse", "fsim")


def head_to_head(summary: dict[str, Any], *, metric: str = "psnr") -> dict[str, Any]:
    """Model vs Farneback per event category, decided rather than left implicit.

    The project's premise is that classical optical flow fails specifically on fast,
    non-linear cloud motion even when it is competitive on average. A pooled number
    cannot show that either way, and three similar per-category numbers make the
    reader do the subtraction. This records the margin and the verdict directly, so
    "does it beat Farneback on the cases that matter" is answerable by lookup.
    """
    rows = category_rows(summary, metric)
    per_category = {}
    for row in rows:
        m = margin(row["values"], metric)
        per_category[row["category"]] = {
            "n": row["n"],
            "metric": metric,
            "model": row["values"].get("model"),
            "farneback": row["values"].get("farneback"),
            "linear": row["values"].get("linear"),
            "margin_vs_farneback": m,
            "beats_farneback": None if m is None else bool(m > 0),
        }

    overall = summary.get("overall", {}) or {}
    pooled = margin(
        {k: (overall.get(k) or {}).get(metric) for k in ("model", "farneback", "linear")},
        metric,
    )
    wins = [c for c, v in per_category.items() if v["beats_farneback"]]
    return {
        "metric": metric,
        "pooled_margin_vs_farneback": pooled,
        "pooled_beats_farneback": None if pooled is None else bool(pooled > 0),
        "categories_won": sorted(wins),
        "by_category": per_category,
    }


def write_report(
    path: str | Path,
    results: Sequence[SampleResult],
    *,
    run_id: str,
    config_summary: dict[str, Any],
    notes: str | None = None,
) -> dict[str, Any]:
    """Write the comparison report as browser-safe JSON and return it."""
    report: dict[str, Any] = {
        "run_id": run_id,
        "created_at": datetime.now(UTC).isoformat(),
        "config": config_summary,
        "notes": notes,
        "metric_keys": list(METRIC_KEYS),
        "metric_definitions": METRIC_DEFINITIONS,
        "category_disclaimer": CATEGORY_DISCLAIMER,
        "summary": _sanitise(aggregate(results)),
        "head_to_head": _sanitise(head_to_head(aggregate(results))),
        "head_to_head_by_metric": _sanitise(
            {m: head_to_head(aggregate(results), metric=m) for m in VERDICT_METRICS}
        ),
        "samples": [
            {
                "timestamp": r.timestamp.astimezone(UTC).isoformat(),
                "category": r.category.value,
                "method": r.method,
                "metrics": {k: _clean(v) for k, v in r.metrics.items()},
            }
            for r in results
        ],
    }
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
    write_category_charts(report, out.parent)
    return report


def load_report(path: str | Path) -> dict[str, Any]:
    """Read a report written by `write_report`."""
    return json.loads(Path(path).read_text(encoding="utf-8"))
