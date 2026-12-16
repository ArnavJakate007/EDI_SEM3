"""Run the INSAT multi-seed replication: fine-tune, zero-shot and Farneback, 3 seeds.

Pre-registered in `docs/insat-multiseed-preregistration.md` before any seed in this run
was fine-tuned or scored. Nothing here chooses a seed, a metric or a threshold -- those
were fixed there.

For each seed: writes a per-seed config (same as `configs/insat.yaml` except `seed`,
which sets both weight init and the day-quota split, per this project's convention in
`scripts/sweep_flow_source.py`), fine-tunes from the same GOES checkpoint every seed
starts from, then evaluates both the fine-tuned checkpoint and the unmodified zero-shot
checkpoint on that seed's own test split.

    python scripts/insat_multiseed.py --seeds 1337 2024 7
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
START_CHECKPOINT = Path("checkpoints/clean_classical_s1337/best.pt")
LOG = Path("experiments/insat_multiseed.json")
REPORT_DIR = Path("reports/insat_multiseed")


def write_seed_config(seed: int, out_dir: Path, tmp: Path) -> Path:
    cfg = yaml.safe_load(BASE_CONFIG.read_text(encoding="utf-8"))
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
        help="Seeds to replicate over; each sets both init and the split.",
    )
    args = ap.parse_args()

    REPORT_DIR.mkdir(parents=True, exist_ok=True)
    log: list[dict] = []
    failed_seeds: list[int] = []

    for i, seed in enumerate(args.seeds, 1):
        print(f"\n[{i}/{len(args.seeds)}] seed {seed}", flush=True)
        ckpt_dir = Path(f"checkpoints/insat_multiseed_s{seed}")
        cfg_path = write_seed_config(
            seed, ckpt_dir, Path(f"experiments/configs/insat_multiseed_s{seed}.yaml")
        )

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
                str(START_CHECKPOINT),
            ]
        )
        entry = {"seed": seed, "config": str(cfg_path), "finetune_returncode": ft.returncode}
        if ft.returncode != 0:
            failed_seeds.append(seed)
            log.append(entry)
            LOG.write_text(json.dumps(log, indent=2), encoding="utf-8")
            continue

        print("  evaluate fine-tuned vs farneback:", flush=True)
        ft_report = REPORT_DIR / f"finetuned_s{seed}.json"
        ev1 = run(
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
                "model,farneback",
                "--out",
                str(ft_report),
            ]
        )
        entry["finetuned_eval_returncode"] = ev1.returncode
        entry["finetuned_report"] = str(ft_report)

        print("  evaluate zero-shot (same seed's test split):", flush=True)
        zs_report = REPORT_DIR / f"zeroshot_s{seed}.json"
        ev2 = run(
            [
                sys.executable,
                "-m",
                "sattsr.cli",
                "evaluate",
                "-c",
                str(cfg_path),
                "--checkpoint",
                str(START_CHECKPOINT),
                "--methods",
                "model",
                "--out",
                str(zs_report),
            ]
        )
        entry["zeroshot_eval_returncode"] = ev2.returncode
        entry["zeroshot_report"] = str(zs_report)

        if ev1.returncode != 0 or ev2.returncode != 0:
            failed_seeds.append(seed)
        log.append(entry)
        LOG.write_text(json.dumps(log, indent=2), encoding="utf-8")

    print(f"\n{len(args.seeds) - len(failed_seeds)}/{len(args.seeds)} seeds fully ok")
    if failed_seeds:
        print(f"failed: {failed_seeds}")
    return 1 if failed_seeds else 0


if __name__ == "__main__":
    raise SystemExit(main())
