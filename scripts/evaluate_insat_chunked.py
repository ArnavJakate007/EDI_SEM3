"""Evaluate a split in fresh-process chunks, so a crash costs one chunk, not the run.

`sattsr evaluate` crashed twice on the 103-day archive's 1,821-triplet test split with
`MemoryError` inside SSIM/FSIM's small (~10 MiB) scratch-array allocations -- despite
gigabytes of total free RAM, consistent with heap fragmentation building up over a
single long-lived process (each crash got further than the last: 212, then 548 of
1821, never the same point twice). A single long process cannot un-fragment its own
heap. Restarting the process periodically can: this orchestrator scores the split in
fixed-size chunks, each chunk run as its own `python -m sattsr.cli`-style subprocess
(via `--_worker`, re-using the exact same model-loading and scoring code), so each
chunk starts with a clean heap. A chunk whose partial result file already exists is
skipped, so re-running this same command after a crash only re-attempts the chunk that
was in flight.

    python scripts/evaluate_insat_chunked.py --config configs/insat_v4.yaml \
        --checkpoint checkpoints/insat_v4_s1337/best.pt --out reports/insat_v4_test.json \
        --split test --chunk-size 150
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

from sattsr.cli import (
    build_model,
    evaluation_provenance,
    evaluation_triplets,
    load_checkpoint,
    load_config,
    resolve_device,
)
from sattsr.eval.events import EventCategory
from sattsr.eval.report import (
    DEFAULT_METHODS,
    CoolingBand,
    SampleResult,
    evaluate_triplets,
    write_report,
)


def _chunk_dir(out: Path) -> Path:
    d = out.parent / f"_{out.stem}_chunks"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _worker(args: argparse.Namespace) -> int:
    """Score triplets[start:start+count] of the named split; write them as JSON."""
    cfg = load_config(args.config)
    dev = resolve_device(args.device)
    model = build_model(cfg.model)
    load_checkpoint(args.checkpoint, model, map_location=str(dev))
    model.eval().to(dev)

    triplets = evaluation_triplets(cfg, split=args.split)
    chunk = triplets[args.start : args.start + args.count]
    methods = args.methods.split(",")
    results = evaluate_triplets(
        model,
        chunk,
        device=dev,
        norm=cfg.data.normalization,
        tile_size=cfg.train.tile_size,
        tile_overlap=cfg.train.tile_overlap,
        methods=methods,
        progress=False,
    )
    payload = [
        {
            "timestamp": r.timestamp.astimezone(UTC).isoformat(),
            "category": r.category.value,
            "method": r.method,
            "metrics": r.metrics,
            "cooling": r.cooling.value,
        }
        for r in results
    ]
    Path(args.chunk_out).write_text(json.dumps(payload), encoding="utf-8")
    return 0


def _load_chunk(path: Path) -> list[SampleResult]:
    rows = json.loads(path.read_text(encoding="utf-8"))
    return [
        SampleResult(
            timestamp=datetime.fromisoformat(r["timestamp"]),
            category=EventCategory(r["category"]),
            method=r["method"],
            metrics=r["metrics"],
            cooling=CoolingBand(r["cooling"]),
        )
        for r in rows
    ]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--config", type=Path, required=True, help="experiment YAML, e.g. configs/insat_v4.yaml"
    )
    ap.add_argument(
        "--checkpoint", type=Path, required=True, help="model checkpoint to score (best.pt)"
    )
    ap.add_argument(
        "--out",
        type=Path,
        required=True,
        help="merged report JSON; per-chunk partials are written beside it",
    )
    ap.add_argument("--split", default="test", help="split to score (default: test)")
    ap.add_argument(
        "--device", default="auto", help="torch device: auto, cpu or cuda (default: auto)"
    )
    ap.add_argument(
        "--chunk-size",
        type=int,
        default=150,
        help="triplets per fresh worker process (default: 150)",
    )
    ap.add_argument(
        "--methods",
        default=",".join(DEFAULT_METHODS),
        help="comma-separated methods to score (default: %(default)s)",
    )
    # Internal: invoked by this same script, as a fresh subprocess, to score one chunk.
    ap.add_argument("--_worker", action="store_true", help=argparse.SUPPRESS)
    ap.add_argument("--start", type=int, help=argparse.SUPPRESS)
    ap.add_argument("--count", type=int, help=argparse.SUPPRESS)
    ap.add_argument("--chunk-out", help=argparse.SUPPRESS)
    args = ap.parse_args()

    if args._worker:
        return _worker(args)

    cfg = load_config(args.config)
    n = len(evaluation_triplets(cfg, split=args.split))
    chunk_dir = _chunk_dir(args.out)
    starts = list(range(0, n, args.chunk_size))
    print(f"{n} triplets, {len(starts)} chunk(s) of up to {args.chunk_size}")

    for i, start in enumerate(starts, 1):
        count = min(args.chunk_size, n - start)
        chunk_out = chunk_dir / f"{start:06d}.json"
        if chunk_out.exists():
            print(f"[{i}/{len(starts)}] {chunk_out.name} already scored, skipping")
            continue
        print(
            f"[{i}/{len(starts)}] scoring triplets[{start}:{start + count}] -> {chunk_out.name}",
            flush=True,
        )
        proc = subprocess.run(
            [
                sys.executable,
                __file__,
                "--_worker",
                "--config",
                str(args.config),
                "--checkpoint",
                str(args.checkpoint),
                "--split",
                args.split,
                "--device",
                args.device,
                "--methods",
                args.methods,
                "--start",
                str(start),
                "--count",
                str(count),
                "--chunk-out",
                str(chunk_out),
            ]
        )
        if proc.returncode != 0:
            print(
                f"chunk starting at {start} failed (exit {proc.returncode}); "
                "re-run this same command to retry just this chunk"
            )
            return 1

    results: list[SampleResult] = []
    for start in starts:
        results.extend(_load_chunk(chunk_dir / f"{start:06d}.json"))

    report = write_report(
        args.out,
        results,
        run_id=args.out.parent.name,
        config_summary={
            "sensor": cfg.data.sensor,
            "checkpoint": str(args.checkpoint),
            "provenance": evaluation_provenance(
                cfg,
                checkpoint=args.checkpoint,
                split=args.split,
                n_scored=len({r.timestamp for r in results}),
                n_available=n,
            ),
        },
    )
    for method, metrics in report["summary"]["overall"].items():
        print(f"{method:>10}  psnr={metrics.get('psnr')}  ssim={metrics.get('ssim')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
