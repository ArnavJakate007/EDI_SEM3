"""Run the INSAT hyperparameter search: a 3x3 grid over lr x lr_head_multiplier.

Pre-registered in `docs/insat-hparam-search-preregistration.md` before any combination
below was fine-tuned. Nothing here chooses a winner -- that rule (highest val PSNR,
read straight from each run's `best.pt`) was fixed there, and the test split is not
touched by this script at all; scoring the winner on test is a separate, one-shot step
done after this search finishes.

For each (lr, lr_head_multiplier) pair: writes a per-combination config (same as
`configs/insat_v3.yaml` except those two fields and `checkpoint_dir`), fine-tunes from
the same GOES checkpoint every INSAT run starts from, and records the best-epoch val
PSNR straight out of the resulting checkpoint -- no evaluation run needed to rank runs.

    python scripts/insat_hparam_search.py
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

import torch
import yaml

BASE_CONFIG = Path("configs/insat_v3.yaml")
START_CHECKPOINT = Path("checkpoints/clean_classical_s1337/best.pt")
LOG = Path("experiments/insat_hparam_search.json")
LRS = (2.5e-5, 5.0e-5, 1.0e-4)
HEAD_MULTS = (5.0, 10.0, 20.0)


def slug(lr: float, head_mult: float) -> str:
    return f"lr{lr:.1e}_hm{head_mult:g}".replace("+", "")


def write_combo_config(lr: float, head_mult: float, out_dir: Path, tmp: Path) -> Path:
    cfg = yaml.safe_load(BASE_CONFIG.read_text(encoding="utf-8"))
    cfg["train"]["lr"] = lr
    cfg["train"]["lr_head_multiplier"] = head_mult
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
    args = ap.parse_args()

    combos = [(lr, hm) for lr in LRS for hm in HEAD_MULTS]
    log: list[dict] = []
    failed: list[str] = []

    for i, (lr, head_mult) in enumerate(combos, 1):
        name = slug(lr, head_mult)
        print(f"\n[{i}/{len(combos)}] lr={lr:g} lr_head_multiplier={head_mult:g}", flush=True)
        ckpt_dir = Path(f"checkpoints/insat_hparam_{name}_s1337")
        cfg_path = write_combo_config(
            lr, head_mult, ckpt_dir, Path(f"experiments/configs/insat_hparam_{name}.yaml")
        )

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
        entry = {
            "lr": lr,
            "lr_head_multiplier": head_mult,
            "config": str(cfg_path),
            "checkpoint_dir": str(ckpt_dir),
            "finetune_returncode": ft.returncode,
        }
        if ft.returncode != 0:
            failed.append(name)
            log.append(entry)
            LOG.write_text(json.dumps(log, indent=2), encoding="utf-8")
            continue

        best_path = ckpt_dir / "best.pt"
        state = torch.load(best_path, map_location="cpu", weights_only=False)
        entry["best_val_psnr"] = state["best_metric"]
        entry["best_epoch"] = state["epoch"]
        print(
            f"    best_val_psnr={entry['best_val_psnr']:.3f} at epoch {entry['best_epoch'] + 1}",
            flush=True,
        )
        log.append(entry)
        LOG.write_text(json.dumps(log, indent=2), encoding="utf-8")

    ok = len(combos) - len(failed)
    print(f"\n{ok}/{len(combos)} combinations fully ok")
    if failed:
        print(f"failed: {failed}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
