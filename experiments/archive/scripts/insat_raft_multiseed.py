"""Run the INSAT RAFT-lite multi-seed replication: fine-tune + evaluate, 3 seeds.

Pre-registered in `docs/insat-raft-multiseed-preregistration.md` before any seed below
was fine-tuned or scored under this design. Nothing here chooses a seed, a metric or a
threshold -- those were fixed there.

The classical arm is NOT retrained here: it reuses the frozen
`checkpoints/insat_multiseed_s{seed}/best.pt` checkpoints and their already-computed
Farneback samples from `reports/insat_multiseed/finetuned_s{seed}.json` (same config,
same seed => same test split). Only the RAFT-lite arm is fine-tuned and evaluated by
this script, with `--methods model` only -- Farneback is not re-run.

    python scripts/insat_raft_multiseed.py --seeds 1337 2024 7
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import yaml

BASE_CONFIG = Path("configs/insat.yaml")
LOG = Path("experiments/insat_raft_multiseed.json")
REPORT_DIR = Path("reports/insat_raft_multiseed")


def write_seed_config(seed: int, out_dir: Path, tmp: Path) -> Path:
    cfg = yaml.safe_load(BASE_CONFIG.read_text(encoding="utf-8"))
    cfg.setdefault("model", {})["flow_source"] = "raft"
    cfg.setdefault("train", {})["seed"] = seed
    cfg["train"]["checkpoint_dir"] = str(out_dir)
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8")
    return tmp


def run(cmd: list[str]) -> subprocess.CompletedProcess:
    started = time.time()
    done = subprocess.run(cmd, capture_output=True, text=True)
    tail = (done.stdout or done.stderr).strip().splitlines()[-1:] or [""]
    print(
        f"    {'FAILED' if done.returncode else 'ok'} "
        f"in {(time.time() - started) / 60:.1f} min: {tail[0][:140]}",
        flush=True,
    )
    return done


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--seeds",
        type=int,
        nargs="+",
        default=[1337, 2024, 7],
        help="Seeds to replicate over; each sets both RAFT init and the "
        "day-quota split, matching the classical arm's own seed.",
    )
    args = ap.parse_args()

    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    log: list[dict] = []
    failed_seeds: list[int] = []

    for i, seed in enumerate(args.seeds, 1):
        print(f"\n[{i}/{len(args.seeds)}] seed {seed}", flush=True)
        ckpt_dir = Path(f"checkpoints/insat_raft_multiseed_s{seed}")
        cfg_path = write_seed_config(
            seed, ckpt_dir, Path(f"experiments/configs/insat_raft_multiseed_s{seed}.yaml")
        )
        start_ckpt = Path(f"checkpoints/clean_raft_s{seed}/best.pt")

        print("  fine-tune:", flush=True)
        ft = run(
            [
                sys.executable,
                "-m",
                "sattsr.cli",
                "finetune",
                "-c",
                str(cfg_path),
                "--checkpoint",
                str(start_ckpt),
            ]
        )
        entry = {"seed": seed, "config": str(cfg_path), "finetune_returncode": ft.returncode}
        if ft.returncode != 0:
            failed_seeds.append(seed)
            log.append(entry)
            LOG.write_text(json.dumps(log, indent=2), encoding="utf-8")
            continue

        print("  evaluate RAFT-lite fine-tuned (model only, farneback reused):", flush=True)
        report = REPORT_DIR / f"raft_s{seed}.json"
        ev = run(
            [
                sys.executable,
                "-m",
                "sattsr.cli",
                "evaluate",
                "-c",
                str(cfg_path),
                "--checkpoint",
                str(ckpt_dir / "best.pt"),
                "--methods",
                "model",
                "--out",
                str(report),
            ]
        )
        entry["eval_returncode"] = ev.returncode
        entry["report"] = str(report)
        if ev.returncode != 0:
            failed_seeds.append(seed)
        log.append(entry)
        LOG.write_text(json.dumps(log, indent=2), encoding="utf-8")

    print(f"\n{len(args.seeds) - len(failed_seeds)}/{len(args.seeds)} seeds fully ok")
    if failed_seeds:
        print(f"failed: {failed_seeds}")
    return 1 if failed_seeds else 0


if __name__ == "__main__":
    raise SystemExit(main())
