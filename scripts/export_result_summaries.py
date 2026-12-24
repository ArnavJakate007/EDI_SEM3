"""Export the recorded GOES-19 results into tracked, public files under docs/results/.

Reads the evaluation reports in `reports/` (not tracked in git) and the cached frames,
and writes:

    docs/results/runs/<folder>__<name>.json     run summary, intervals, provenance
    docs/results/samples/<folder>__<name>.csv   one row per triplet and method
    docs/results/calibration/cal_s<seed>.json   recorded reliability bins (copied)

No model is run and nothing under reports/ is written. Every check in `main` must pass
before anything is written:

  1. the means of the exported per-sample rows equal the report's `summary.overall`;
  2. the linear-baseline MAE recomputed from cached frames equals the report's, for
     every triplet (this also shows the pixel counts come from the scored frames);
  3. the recorded block-bootstrap intervals are reproduced to the printed precision;
  4. no exported value looks like an absolute local path.

    python scripts/export_result_summaries.py
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import json
import math
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from evaluate_h1prime import MANIFEST, grid_triplets  # noqa: E402

from sattsr.config import load_config  # noqa: E402
from sattsr.data.index import load_cached, scan_cache  # noqa: E402
from sattsr.data.triplets import build_triplets  # noqa: E402
from sattsr.eval.baselines import linear_blend  # noqa: E402
from sattsr.eval.benchmark import block_bootstrap, block_of, pair_samples  # noqa: E402

OUT = ROOT / "docs" / "results"
SEEDS = (1337, 2024, 7)
METRICS = ("mae", "rmse", "psnr", "ssim")
ABSOLUTE_PATH = re.compile(r"[A-Za-z]:[\\/]|/(home|Users)/")

# study id -> (report path pattern, hypotheses, status, verdict, record, triplet source)
STUDIES = {
    "h1_asrun": (
        "reports/test_clean_{arm}_s{seed}.json",
        "H1, H2",
        "H1 negative (confirmatory, rejected 1 of 3); H2 confirmatory, accepted",
        "docs/test-result.md",
        "configs/paper_classical.yaml",
        ("classical", "raft"),
    ),
    "h1_secondary": (
        "reports/test_fixed/test_clean_{arm}_s{seed}.json",
        "H1, H2 (protocol-corrected)",
        "secondary, post-hoc; does not change the H1 verdict",
        "docs/test-result.md",
        "configs/paper_classical.yaml",
        ("classical", "raft"),
    ),
    "h1prime": (
        "reports/h1prime/test_clean_{arm}_s{seed}.json",
        "H1', H2'",
        "confirmatory, accepted",
        "docs/h1prime-result.md",
        "mesoscale",
        ("classical", "raft"),
    ),
    "h4prime": (
        "reports/h1prime/test_ifnet_width_s{seed}.json",
        "H4'",
        "confirmatory, accepted",
        "docs/h1prime-result.md",
        "mesoscale",
        (None,),
    ),
    "h1_1min": (
        "reports/h1_1min/test_clean_classical_1min_s{seed}.json",
        "H1-1min, H2-1min",
        "confirmatory, accepted; the seed 1337 checkpoint was later overwritten",
        "docs/h1-1min-result.md",
        "configs/paper_classical_1min.yaml",
        (None,),
    ),
    "uncertainty": (
        "reports/calibration_rerun/var_s{seed}.json",
        "variance-head image report",
        "confirmatory study of the variance head; calibration is in ../calibration/",
        "docs/calibration-rerun-result.md",
        "configs/var_s{seed}.yaml",
        (None,),
    ),
}

# Intervals as printed in the result documents: (study, arm, seed) -> MAE margin of the
# model over Farneback in kelvin, with its 95% block-bootstrap interval.
RECORDED_MAE_MARGIN = {
    ("h1_asrun", "classical", 1337): (0.081, 0.066, 0.095),
    ("h1_asrun", "classical", 2024): (-0.060, -0.252, 0.089),
    ("h1_asrun", "classical", 7): (0.007, -0.144, 0.071),
    ("h1prime", "classical", 1337): (0.075, 0.044, 0.104),
    ("h1prime", "classical", 2024): (0.076, 0.046, 0.105),
    ("h1prime", "classical", 7): (0.079, 0.049, 0.107),
    ("h1_1min", None, 1337): (0.190, 0.116, 0.286),
    ("h1_1min", None, 2024): (0.192, 0.118, 0.288),
    ("h1_1min", None, 7): (0.190, 0.116, 0.287),
}


class Gate(Exception):
    """A check failed. Nothing is written."""


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def file_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def posix(value: object) -> object:
    """Backslash paths recorded on Windows, written with forward slashes."""
    if isinstance(value, str):
        return value.replace("\\", "/")
    if isinstance(value, dict):
        return {k: posix(v) for k, v in value.items()}
    if isinstance(value, list):
        return [posix(v) for v in value]
    return value


_TRIPLETS: dict[str, dict[str, object]] = {}
_FRAMES: dict[tuple[str, str], dict] = {}


def triplets_for(source: str) -> dict[str, object]:
    """Target timestamp -> triplet, rebuilt from the frame cache."""
    if source not in _TRIPLETS:
        if source == "mesoscale":
            days = json.loads((ROOT / MANIFEST).read_text(encoding="utf-8"))["test"]
            refs = scan_cache(ROOT / "cache" / "goes19_1min", "goes19")
            found = []
            for day in days:
                folder = day.replace("-", "")
                found += grid_triplets([r for r in refs if r.path.parent.name == folder])
        else:
            cfg = load_config(ROOT / source)
            refs = scan_cache(ROOT / cfg.data.cache_root, cfg.data.sensor)
            found = build_triplets(
                refs,
                step=timedelta(minutes=cfg.data.cadence_minutes),
                tolerance=timedelta(minutes=cfg.data.tolerance_minutes),
            )
        _TRIPLETS[source] = {t.t1.timestamp.isoformat(): t for t in found}
    return _TRIPLETS[source]


def frame_facts(source: str, stamp: str) -> dict:
    """Pixel counts and the linear baseline's MAE for one triplet, from cached frames."""
    key = (source, stamp)
    if key not in _FRAMES:
        triplet = triplets_for(source).get(stamp)
        if triplet is None:
            raise Gate(f"{source}: no cached triplet for target time {stamp}")
        i0, truth, i2 = (load_cached(r) for r in (triplet.t0, triplet.t1, triplet.t2))
        target = np.isfinite(truth)
        linear = linear_blend(i0, i2, float(triplet.t))
        scored = target & np.isfinite(linear)
        _FRAMES[key] = {
            "t": float(triplet.t),
            "total": int(truth.size),
            "linear": int(scored.sum()),
            "filled": int((target & (np.isfinite(i0) | np.isfinite(i2))).sum()),
            "target": int(target.sum()),
            "any_input_missing": not (np.isfinite(i0).all() and np.isfinite(i2).all()),
            "linear_mae": float(np.abs(linear[scored].astype(np.float64) - truth[scored]).mean())
            if scored.any()
            else math.nan,
        }
    return _FRAMES[key]


def number(value: object) -> str:
    if value is None or not math.isfinite(float(value)):
        return ""
    return repr(float(value))


def validity(metrics: dict, n_valid: int | None) -> str:
    if n_valid == 0:
        return "no_valid_pixels"
    if any(metrics.get(m) is None or not math.isfinite(float(metrics[m])) for m in METRICS):
        return "not_finite"
    if float(metrics["psnr"]) >= 100.0:
        return "psnr_capped"
    return "ok"


def interval(samples: list, metric: str, other: str) -> dict | None:
    paired = pair_samples(samples, metric=metric, a="model", b=other, block="week")
    if len(paired.blocks) < 2:
        return None
    ci = block_bootstrap(paired)
    won = sum(
        np.mean([(x - y) if metric == "psnr" else (y - x) for x, y in rows]) > 0
        for rows in paired.blocks.values()
    )
    return {
        "estimate": ci.estimate,
        "lo": ci.lo,
        "hi": ci.hi,
        "blocks": len(paired.blocks),
        "blocks_won": int(won),
        "n": sum(len(rows) for rows in paired.blocks.values()),
    }


def export_run(study: str, arm: str | None, seed: int) -> tuple[str, dict, str]:
    pattern, hypotheses, status, record, source, _ = STUDIES[study]
    path = ROOT / pattern.format(arm=arm, seed=seed)
    source = source.format(seed=seed)
    report = json.loads(path.read_text(encoding="utf-8"))
    config = report.get("config") or {}
    provenance = config.get("provenance") or {}
    samples = report["samples"]
    folder = path.parent.relative_to(ROOT / "reports").as_posix()
    folder = "test_10min" if folder == "." else folder
    experiment = f"{folder}/{path.stem}"

    checkpoint = Path(str(config.get("checkpoint", "")).replace("\\", "/"))
    recorded = provenance.get("checkpoint_sha256")
    if recorded and (ROOT / checkpoint).is_file():
        verification = "match" if file_sha256(ROOT / checkpoint) == recorded else "mismatch"
    else:
        verification = "not_recorded"

    rows = []
    for s in sorted(samples, key=lambda s: (s["timestamp"], s["method"])):
        stamp, method, metrics = s["timestamp"], s["method"], s["metrics"]
        facts = frame_facts(source, stamp)
        if method == "linear":
            n_valid = facts["linear"]
            reported = metrics.get("mae")
            if reported is not None and abs(facts["linear_mae"] - float(reported)) > 1e-3:
                raise Gate(
                    f"{experiment} {stamp}: linear MAE {facts['linear_mae']:.6f} from the "
                    f"cache, {float(reported):.6f} in the report"
                )
        elif method == "model" and study == "h1_asrun" and facts["any_input_missing"]:
            n_valid = None  # the as-run protocol filled missing pixels differently
        else:
            n_valid = facts["filled"]
        year, week, _day = datetime.fromisoformat(stamp).isocalendar()
        rows.append(
            {
                "experiment_id": experiment,
                "seed": seed,
                "checkpoint_sha256": recorded or "",
                "checkpoint_verification": verification,
                "timestamp_utc": stamp,
                "test_block": f"{year}-W{week:02d}",
                "t_fraction": f"{facts['t']:.6f}",
                "category": s.get("category", ""),
                "method": method,
                "mae_k": number(metrics.get("mae")),
                "rmse_k": number(metrics.get("rmse")),
                "psnr_db": number(metrics.get("psnr")),
                "ssim": number(metrics.get("ssim")),
                "metric_validity": validity(metrics, n_valid),
                "n_pixels_total": facts["total"],
                "n_pixels_valid": "" if n_valid is None else n_valid,
            }
        )

    overall = report["summary"]["overall"]
    for method, means in overall.items():
        for metric, column in zip(METRICS, ("mae_k", "rmse_k", "psnr_db", "ssim"), strict=True):
            values = [float(r[column]) for r in rows if r["method"] == method and r[column]]
            if values and abs(float(np.mean(values)) - float(means[metric])) > 1e-9:
                raise Gate(f"{experiment}: mean of exported {method} {metric} differs")

    methods = sorted({s["method"] for s in samples})
    intervals = {
        f"{metric}_vs_{other}": interval(samples, metric, other)
        for metric in ("mae", "rmse", "psnr")
        for other in methods
        if other != "model"
    }
    expected = RECORDED_MAE_MARGIN.get((study, arm, seed))
    if expected:
        got = intervals["mae_vs_farneback"]
        for value, wanted in zip((got["estimate"], got["lo"], got["hi"]), expected, strict=True):
            if abs(value - wanted) > 0.0006:
                raise Gate(f"{experiment}: interval {value:.4f} differs from recorded {wanted}")

    stamps = {s["timestamp"] for s in samples}
    summary = {
        "experiment_id": experiment,
        "study": study,
        "hypotheses": hypotheses,
        "status": status,
        "record": record,
        "arm": arm,
        "seed": seed,
        "sensor": "goes19",
        "split": provenance.get("split"),
        "n_scored": len(stamps),
        "test_blocks": sorted({str(block_of(datetime.fromisoformat(s), "week")) for s in stamps}),
        "summary": report["summary"],
        "intervals": intervals,
        "checkpoint": {
            "path": checkpoint.as_posix(),
            "recorded_sha256": recorded,
            "verification": verification,
        },
        "source": {
            "report": path.relative_to(ROOT).as_posix(),
            "report_sha256": sha256(path),
            "git_commit": provenance.get("git_commit"),
            "manifest": posix(provenance.get("manifest")),
            "manifest_sha256": provenance.get("manifest_sha256"),
        },
    }

    table = io.StringIO()
    writer = csv.DictWriter(table, fieldnames=list(rows[0]), lineterminator="\n")
    writer.writeheader()
    writer.writerows(rows)
    return experiment.replace("/", "__"), summary, table.getvalue()


def main() -> int:
    argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    ).parse_args()
    files: dict[Path, str] = {}
    try:
        for study, spec in STUDIES.items():
            for arm in spec[-1]:
                for seed in SEEDS:
                    stem, summary, table = export_run(study, arm, seed)
                    text = json.dumps(summary, indent=2, sort_keys=False) + "\n"
                    files[OUT / "runs" / f"{stem}.json"] = text
                    files[OUT / "samples" / f"{stem}.csv"] = table
                    print(f"checked {stem}: {summary['n_scored']} triplets", flush=True)

        # NaN marks an undefined score; write null so the public file is strict JSON.
        tvl1 = json.loads(
            (ROOT / "reports/h1prime/baseline_tvl1.json").read_text("utf-8"),
            parse_constant=lambda _: None,
        )
        files[OUT / "runs" / "h1prime__baseline_tvl1.json"] = json.dumps(tvl1, indent=2) + "\n"
        for seed in SEEDS:
            source = ROOT / f"reports/calibration/cal_s{seed}.json"
            files[OUT / "calibration" / f"cal_s{seed}.json"] = source.read_text("utf-8")
        for path, text in files.items():
            if ABSOLUTE_PATH.search(text):
                raise Gate(f"{path.name}: contains what looks like an absolute local path")
    except Gate as failure:
        print(f"STOPPED, nothing written: {failure}", file=sys.stderr)
        return 1

    for path, text in files.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")
    size = sum(len(t) for t in files.values()) / 1e6
    print(f"wrote {len(files)} files, {size:.1f} MB")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
