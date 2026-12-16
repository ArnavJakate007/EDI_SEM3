"""Retrain the classical-vs-learned-flow comparison under the three-way split.

Committed rather than run ad hoc, because the previous sweep was not. Six checkpoints
exist on disk from it and the repository holds no record of how they were launched, so
two questions about them cannot be answered: whether they were week-blocked as their
config claims or day-blocked as `scripts/train_goes.py` would have made them, and why
`paper_classical_s1337` carries a 6-channel refiner while the arm it is paired against
carries 7. Both are now moot -- every arm is retrained here -- and both are the reason
this file exists.

What this sweep fixes, beyond the confound:

  * every arm trains on `train` only, so the `test` blocks are untouched by fitting;
  * `best.pt` is selected on `val`, so `test` is untouched by selection too;
  * each checkpoint records its split digests, so two runs can be *shown* to share a
    split rather than assumed to.

    python scripts/sweep_flow_source.py --seeds 1337 2024 7
    python scripts/sweep_flow_source.py --seeds 1337 --order chronological
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import yaml

ARMS = {"classical": "configs/paper_classical.yaml", "raft": "configs/paper_raft.yaml"}


def write_arm_config(base: Path, *, seed: int, order: str, out_dir: Path, tmp: Path) -> Path:
    """A config per run, written out so the exact inputs of each arm are on disk."""
    cfg = yaml.safe_load(base.read_text(encoding="utf-8"))
    train = cfg.setdefault("train", {})
    train["seed"] = seed
    train["split_order"] = order
    train["split_block"] = "week"
    train["checkpoint_dir"] = str(out_dir)
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return tmp


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--seeds",
        type=int,
        nargs="+",
        default=[1337, 2024, 7],
        help="Seeds to run. The seed sets both weight init and the split.",
    )
    ap.add_argument(
        "--order",
        default="stratified",
        choices=["stratified", "chronological"],
        help="Split order; chronological is the robustness variant.",
    )
    ap.add_argument(
        "--arms",
        nargs="+",
        default=list(ARMS),
        choices=list(ARMS),
        help="Which flow sources to train. Both, for a paired comparison.",
    )
    ap.add_argument("--tag", default="clean", help="Prefix for the checkpoint directory.")
    ap.add_argument(
        "--dry-run",
        action="store_true",
        help="List the runs and their checkpoint directories, then stop.",
    )
    args = ap.parse_args()

    suffix = "" if args.order == "stratified" else f"_{args.order[:5]}"
    runs = [
        (arm, seed, Path(f"checkpoints/{args.tag}_{arm}{suffix}_s{seed}"))
        for seed in args.seeds
        for arm in args.arms
    ]
    print(f"{len(runs)} runs, {args.order} order:")
    for arm, seed, out in runs:
        print(f"  {arm:10} seed {seed:5}  -> {out}")
    if args.dry_run:
        return 0

    log: list[dict] = []
    for i, (arm, seed, out) in enumerate(runs, 1):
        cfg_path = write_arm_config(
            Path(ARMS[arm]),
            seed=seed,
            order=args.order,
            out_dir=out,
            tmp=Path(f"experiments/configs/{out.name}.yaml"),
        )
        print(f"\n[{i}/{len(runs)}] {arm} seed {seed} -> {out}", flush=True)
        started = time.time()
        done = subprocess.run(
            [sys.executable, "-m", "sattsr.cli", "train", "-c", str(cfg_path)],
            capture_output=True,
            text=True,
        )
        tail = (done.stdout or done.stderr).strip().splitlines()[-1:] or [""]
        print(
            f"      {done.returncode and 'FAILED' or 'ok'} "
            f"in {(time.time() - started) / 60:.1f} min: {tail[0][:120]}",
            flush=True,
        )
        log.append(
            {
                "arm": arm,
                "seed": seed,
                "order": args.order,
                "checkpoint_dir": str(out),
                "config": str(cfg_path),
                "returncode": done.returncode,
                "minutes": round((time.time() - started) / 60, 2),
            }
        )
        Path("experiments/sweep_flow_source.json").write_text(
            json.dumps(log, indent=2), encoding="utf-8"
        )

    failed = [r for r in log if r["returncode"]]
    print(f"\n{len(log) - len(failed)}/{len(log)} runs ok")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
