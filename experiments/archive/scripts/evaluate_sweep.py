"""Score every completed sweep arm on the frozen test split, once.

Pre-registered in `docs/test-split-preregistration.md`. Run after the sweep finishes,
not during: every arm must be selected on validation before any of them is scored on
test, or the test split has participated in selection.

The digest gate is the point of this script existing rather than a shell loop. Each
checkpoint records the sample digest of the test split it was trained against; an arm
whose digest does not match the frozen manifest was trained on a different split and
is excluded and reported as excluded, never quietly re-split to fit.

    python scripts/evaluate_sweep.py --limit 160
    python scripts/evaluate_sweep.py --limit 160 --arms clean_classical_s1337
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import subprocess
import sys
import time
from pathlib import Path

import torch

#: One manifest per seed, because the seed sets both weight init and which weeks are
#: held out. Within a seed the two arms share an identical test split, which is what
#: makes their comparison paired; across seeds the splits deliberately differ, so a
#: result that survives only one particular choice of held-out weeks is not a result.
MANIFEST_DIR = Path("experiments/manifests")


def manifest_for(seed: int, *, order: str = "") -> Path:
    suffix = f"_{order}" if order else ""
    return MANIFEST_DIR / f"final_split_v1{suffix}_s{seed}.csv"


def manifest_test_digest(path: Path) -> str | None:
    """Digest of a frozen manifest's test rows, recomputed rather than trusted."""
    if not path.exists():
        return None
    with path.open(encoding="utf-8") as fh:
        ids = sorted(r["sample_id"] for r in csv.DictReader(fh) if r["split"] == "test")
    return hashlib.sha256("\n".join(ids).encode()).hexdigest()


def audit(checkpoint: Path) -> dict:
    """Everything about an arm that has to match before it may be scored.

    Includes whether the run actually finished. A `best.pt` read while its run is
    still going is a real hazard, not a hypothetical one: half-way through this sweep
    the raft arm's best-so-far sat at epoch 19 of 40 and looked, against a completed
    classical arm, like a 4 dB gap. `last.pt`'s epoch against the configured epoch
    count is what distinguishes an underperforming arm from an unfinished one.
    """
    payload = torch.load(checkpoint, map_location="cpu", weights_only=False)
    state = payload["model_state"]
    extra = payload.get("extra") or {}
    config = payload.get("config") or {}
    first_conv = state.get("refine.downs.0.0.weight")
    planned = (config.get("train") or {}).get("epochs")
    last = checkpoint.parent / "last.pt"
    reached = None
    if last.exists():
        reached = torch.load(last, map_location="cpu", weights_only=False).get("epoch")
    return {
        "epochs_planned": planned,
        "epochs_reached": None if reached is None else reached + 1,
        "finished": bool(planned and reached is not None and reached + 1 >= planned),
        "checkpoint": str(checkpoint),
        "sha256": hashlib.sha256(checkpoint.read_bytes()).hexdigest(),
        "epoch": payload.get("epoch"),
        "val_psnr": payload.get("best_metric"),
        "refine_in_ch": None if first_conv is None else int(first_conv.shape[1]),
        "n_params": int(sum(v.numel() for v in state.values())),
        "flow_source": (config.get("model") or {}).get("flow_source"),
        "seed": (config.get("train") or {}).get("seed"),
        "loss": config.get("loss"),
        "git_commit": extra.get("git_commit"),
        "test_digest": extra.get("test_digest"),
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--arms",
        nargs="*",
        default=None,
        help="Checkpoint directory names. Default: every checkpoints/clean_*.",
    )
    ap.add_argument(
        "--limit",
        type=int,
        default=160,
        help="Test samples per arm, spread evenly. Pre-registered at 160.",
    )
    ap.add_argument("--device", default="auto", help="Passed through to the CLI.")
    ap.add_argument(
        "--out-dir",
        type=Path,
        default=Path("reports"),
        help="Where the per-arm report JSONs are written.",
    )
    ap.add_argument(
        "--audit-only",
        action="store_true",
        help="Print the integrity table and stop without scoring anything.",
    )
    args = ap.parse_args()

    names = args.arms or sorted(
        p.name for p in Path("checkpoints").glob("clean_*") if (p / "best.pt").exists()
    )
    if not names:
        print("no completed clean_* arms found")
        return 1

    rows, runnable = [], []
    for name in names:
        ckpt = Path("checkpoints") / name / "best.pt"
        row = audit(ckpt) | {"arm": name}
        frozen = manifest_test_digest(manifest_for(row["seed"] or 0))
        row["expected_digest"] = frozen
        row["digest_matches"] = frozen is not None and row["test_digest"] == frozen
        rows.append(row)
        if row["digest_matches"] and row["finished"]:
            runnable.append(name)

    # Pairing is what the comparison actually rests on: the two arms of one seed must
    # have scored the identical test samples. Across seeds the splits differ on
    # purpose -- the seed sets both weight init and which weeks are held out -- so
    # comparing digests globally rejects the design itself, which is what the first
    # version of this gate did.
    by_seed: dict[object, set] = {}
    for row in rows:
        by_seed.setdefault(row["seed"], set()).add(row["test_digest"])

    head = f"{'arm':26} {'flow':10} {'seed':>5} {'ch':>3} {'epochs':>7} {'valPSNR':>8} status"
    print(head)
    print("-" * len(head))
    for row in rows:
        if not row["digest_matches"]:
            status = "EXCLUDED: trained against a different test split"
        elif not row["finished"]:
            status = (
                f"EXCLUDED: still training ({row['epochs_reached']}/{row['epochs_planned']} epochs)"
            )
        else:
            status = "ok"
        epochs = f"{row['epochs_reached']}/{row['epochs_planned']}"
        print(
            f"{row['arm']:26} {str(row['flow_source']):10} {str(row['seed']):>5} "
            f"{str(row['refine_in_ch']):>3} {epochs:>7} "
            f"{(row['val_psnr'] or float('nan')):>8.3f} {status}"
        )

    distinct = {
        "channels": {r["refine_in_ch"] for r in rows if r["digest_matches"] and r["finished"]},
        "losses": {
            json.dumps(r["loss"], sort_keys=True)
            for r in rows
            if r["digest_matches"] and r["finished"]
        },
        "commits": {r["git_commit"] for r in rows if r["digest_matches"] and r["finished"]},
    }
    print("\nper-seed pairing (both arms of a seed must share one test split):")
    for seed in sorted(by_seed, key=str):
        digests = by_seed[seed]
        arms = [r["arm"] for r in rows if r["seed"] == seed]
        verdict = "PAIRED" if len(digests) == 1 else f"NOT PAIRED ({len(digests)} splits)"
        print(f"  seed {str(seed):>5}: {verdict:22} {', '.join(arms)}")

    print(
        f"\nacross runnable arms: channels={distinct['channels']} "
        f"loss_variants={len(distinct['losses'])} commits={len(distinct['commits'])}"
    )
    if len(distinct["channels"]) > 1:
        print(
            "  !! arms differ in refiner input width -- NOT an architecture-controlled "
            "comparison, which is the confound that invalidated seed 1337 before"
        )
    if len(distinct["losses"]) > 1:
        print("  !! arms differ in loss weights -- the comparison varies more than one factor")

    Path("experiments/test_eval_audit.json").write_text(
        json.dumps(rows, indent=2), encoding="utf-8"
    )
    print("\naudit written to experiments/test_eval_audit.json")
    if args.audit_only:
        return 0

    args.out_dir.mkdir(parents=True, exist_ok=True)
    for i, name in enumerate(runnable, 1):
        out = args.out_dir / f"test_{name}.json"
        cfg = Path("experiments/configs") / f"{name}.yaml"
        if not cfg.exists():
            print(f"[{i}/{len(runnable)}] {name}: no config at {cfg}, skipped")
            continue
        print(f"\n[{i}/{len(runnable)}] {name} -> {out}", flush=True)
        started = time.time()
        done = subprocess.run(
            [
                sys.executable,
                "-m",
                "sattsr.cli",
                "evaluate",
                "-c",
                str(cfg),
                "--checkpoint",
                str(Path("checkpoints") / name / "best.pt"),
                "--out",
                str(out),
                "--split",
                "test",
                "--limit",
                str(args.limit),
                "--device",
                args.device,
            ],
            capture_output=True,
            text=True,
        )
        tail = [ln for ln in (done.stdout or "").splitlines() if "psnr=" in ln]
        print(
            f"      {'ok' if not done.returncode else 'FAILED'} "
            f"in {(time.time() - started) / 60:.1f} min",
            flush=True,
        )
        for line in tail:
            print(f"      {line}")
        if done.returncode:
            print((done.stderr or "").strip()[-500:])

    print(
        f"\n{len(runnable)} of {len(rows)} arms scored. "
        "Build the table with scripts/benchmark_table.py reports/test_*.json"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
