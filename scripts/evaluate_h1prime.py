"""Score the frozen 10-minute models on the frozen mesoscale test days -- H1' and H2'.

Pre-registered in docs/h1prime-preregistration.md. Writes one report per checkpoint to
`reports/h1prime/test_clean_{arm}_s{seed}.json`, the names `scripts/paired_seeds.py`
reads, so the analysis is the unchanged script that judged H1 and H2.

**It refuses to run early.** A reportable evaluation needs every frozen test day to be
settled: fetched (its directory carries a segment.json) or recorded as failed in the
fetch log. Scoring the days that happen to be present now and the rest later would be
looking twice, which is the forking path the pre-registration exists to close. Missing
days are reported, never replaced.

`--smoke-day` checks the evaluator on a day outside the test set and measures its cost.
Its reports go elsewhere, are marked not reportable, and decide nothing.

    python scripts/evaluate_h1prime.py --smoke-day 2025-07-17 --limit 3 --device cpu \n        --arms clean_classical_s1337 ifnet_width_s1337
    python scripts/evaluate_h1prime.py
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import time
from datetime import timedelta
from pathlib import Path

import torch

from sattsr.config import Config
from sattsr.data.index import scan_cache
from sattsr.data.splits import sample_id
from sattsr.data.triplets import build_triplets
from sattsr.eval.report import DEFAULT_METHODS, evaluate_triplets, write_report
from sattsr.models.interpolator import build_model
from sattsr.train.checkpoint import load_checkpoint

MANIFEST = Path("experiments/manifests/mesoscale_days_v1.json")
FETCH_LOG = Path("experiments/mesoscale_fetch.jsonl")
AUDIT = Path("experiments/test_eval_audit.json")
CACHE = Path("cache/goes19_1min")
#: The six H1'/H2' checkpoints, then the three H4' compact models -- added in the
#: pre-registration's addendum before any test day was scored. Every report lands under
#: its run name; paired_seeds.py reads only test_clean_*, so H4's files cannot leak into
#: the H1'/H2' analysis.
RUNS = [f"clean_{arm}_s{seed}" for seed in (1337, 2024, 7) for arm in ("classical", "raft")]
RUNS += [f"ifnet_width_s{seed}" for seed in (1337, 2024, 7)]
H4_AUDIT = Path("experiments/h4prime_audit.json")
#: Every tenth one-minute frame starts a triplet, so consecutive triplets are not the
#: near-duplicates that starting one on every frame would give.
GRID = 10
STEP = timedelta(minutes=10)
TOLERANCE = timedelta(minutes=1)


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def grid_triplets(day_refs):
    """The pre-registered triplets for one day: t0 on every GRID-th frame."""
    ordered = sorted(day_refs, key=lambda r: r.timestamp)
    grid = {ordered[i].timestamp for i in range(0, len(ordered), GRID)}
    return [
        t for t in build_triplets(ordered, step=STEP, tolerance=TOLERANCE) if t.t0.timestamp in grid
    ]


#: The one status that means the DATA is unavailable -- listings succeeded and no sector
#: held a long enough stable run. Anything else that is not "ok", above all a
#: "FAILED <exception>" record, may be transient: a laptop waking from sleep drops its
#: connections mid-transfer. Counting such a day as permanently missing would let a
#: network blip delete a frozen test day from a pre-registered test.
NO_DATA = "skipped: no sector produced a long enough stable run"


def settled(test_days: list[str], cache: Path, log: Path) -> tuple[list[str], list[str], list[str]]:
    """(present, failed, pending) among the frozen test days.

    A day is failed only if its LATEST log record says the data itself is unusable;
    after a transient failure it stays pending until a retry settles it.
    """
    latest: dict[str, str] = {}
    if log.exists():
        for line in log.read_text(encoding="utf-8").splitlines():
            rec = json.loads(line)
            latest[rec["day"]] = rec.get("status") or ""
    failed_in_log = {day for day, status in latest.items() if status == NO_DATA}
    present, failed, pending = [], [], []
    for day in test_days:
        if (cache / day.replace("-", "") / "segment.json").exists():
            present.append(day)
        elif day in failed_in_log:
            failed.append(day)
        else:
            pending.append(day)
    return present, failed, pending


def git_commit() -> str | None:
    try:
        head = subprocess.run(
            ["git", "rev-parse", "HEAD"], capture_output=True, text=True, check=True
        ).stdout.strip()
        dirty = subprocess.run(
            ["git", "status", "--porcelain"], capture_output=True, text=True, check=True
        ).stdout.strip()
    except Exception:
        return None
    return f"{head}-dirty" if dirty else head


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--smoke-day",
        default=None,
        help="A non-test day to check the evaluator on; not reportable.",
    )
    ap.add_argument(
        "--limit", type=int, default=None, help="Smoke runs only: score at most this many triplets."
    )
    ap.add_argument(
        "--device",
        default="cuda" if torch.cuda.is_available() else "cpu",
        help="Torch device for the model.",
    )
    ap.add_argument(
        "--arms",
        nargs="*",
        default=None,
        help="Smoke runs only: e.g. clean_classical_s1337. Default: all nine.",
    )
    args = ap.parse_args()

    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    smoke = args.smoke_day is not None
    if smoke:
        if args.smoke_day in manifest["test"]:
            print(f"{args.smoke_day} is a frozen TEST day; a smoke run may not touch it")
            return 1
        days, missing = [args.smoke_day], []
        out_dir = Path("reports/h1prime_smoke")
    else:
        if args.limit is not None or args.arms is not None:
            print(
                "--limit and --arms are for smoke runs; the reportable run scores "
                "every triplet with every arm"
            )
            return 1
        days, failed, pending = settled(manifest["test"], CACHE, FETCH_LOG)
        if pending:
            print(f"refusing: {len(pending)} test day(s) not yet settled: {pending}")
            return 1
        missing = failed
        out_dir = Path("reports/h1prime")

    refs = scan_cache(CACHE, "goes19")
    triplets = []
    for day in days:
        triplets += grid_triplets([r for r in refs if r.timestamp.date().isoformat() == day])
    if args.limit:
        triplets = triplets[: args.limit]
    print(
        f"{len(days)} day(s), {len(triplets)} triplets"
        + (f"; missing test days: {missing}" if missing else "")
    )

    audit = {r["arm"]: r["sha256"] for r in json.loads(AUDIT.read_text(encoding="utf-8"))}
    audit |= {
        r["arm"]: r["sha256"] for r in json.loads(H4_AUDIT.read_text(encoding="utf-8"))["arms"]
    }
    wanted = RUNS if not args.arms else [n for n in RUNS if n in args.arms]
    out_dir.mkdir(parents=True, exist_ok=True)
    ids = sorted(sample_id(t, "goes19") for t in triplets)
    for name in wanted:
        ckpt = Path("checkpoints") / name / "best.pt"
        digest = sha256(ckpt)
        if digest != audit.get(name):
            print(f"{name}: checkpoint hash differs from the audit -- excluded")
            continue
        payload = torch.load(ckpt, map_location="cpu", weights_only=False)
        cfg = Config.model_validate(payload["config"])
        model = build_model(cfg.model)
        load_checkpoint(ckpt, model, strict=True)
        model.eval()
        started = time.time()
        results = evaluate_triplets(
            model,
            triplets,
            device=torch.device(args.device),
            norm=cfg.data.normalization,
            tile_size=cfg.train.tile_size,
            tile_overlap=cfg.train.tile_overlap,
            methods=DEFAULT_METHODS,
        )
        provenance = {
            "git_commit": git_commit(),
            "checkpoint_sha256": digest,
            "split": "smoke" if smoke else "mesoscale_test",
            "split_is_reportable": not smoke,
            "manifest": str(MANIFEST),
            "manifest_sha256": sha256(MANIFEST),
            "days_scored": days,
            "days_missing": missing,
            "sample_digest": hashlib.sha256("\n".join(ids).encode()).hexdigest(),
            "n_scored": len({r.timestamp for r in results}),
            "n_available": len(triplets),
            "truncated": bool(args.limit),
        }
        write_report(
            out_dir / f"test_{name}.json",
            results,
            run_id=out_dir.name,
            config_summary={"sensor": "goes19", "checkpoint": str(ckpt), "provenance": provenance},
        )
        print(f"  {name}: {len(triplets)} triplets in {time.time() - started:.0f}s", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
