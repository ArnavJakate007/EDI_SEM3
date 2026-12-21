"""Train arms that each differ from the control A0 in pre-registered fields only.

The general form of `scripts/sweep_ifnet.py`, for experiments whose arms change loss
weights as well as model fields. Each arm's config is the **complete effective config
stored inside A0's checkpoint** for that seed, with the arm's fields and the output
directory changed, and the script asserts those are the only fields that differ -- so a
default that drifted since A0 trained cannot leak into a paired comparison.

Experiments, as pre-registered:

  variance   docs/calibration-rerun-preregistration.md
  component  docs/component-ablation-preregistration.md   (norefine needs use_refine)

    python scripts/sweep_from_control.py variance --dry-run
    python scripts/sweep_from_control.py variance
"""

from __future__ import annotations

import argparse
import copy
import json
import subprocess
import sys
import time
from pathlib import Path

import torch
import yaml

EXPERIMENTS: dict[str, dict[str, dict[str, dict]]] = {
    "variance": {
        "var": {"model": {"variance_head": True}, "loss": {"w_nll": 1.0, "w_recon": 0.0}},
    },
    "component": {
        "norefine": {"model": {"use_refine": False}},
        "norad": {"loss": {"w_radiometric": 0.0}},
        "nossim": {"loss": {"w_ssim": 0.0}},
    },
}
SEEDS = (1337, 2024, 7)


def flatten(d: dict, prefix: str = "") -> dict[str, object]:
    out: dict[str, object] = {}
    for k, v in d.items():
        key = f"{prefix}{k}"
        if isinstance(v, dict):
            out |= flatten(v, key + ".")
        else:
            out[key] = v
    return out


def arm_config(control: dict, changes: dict[str, dict], out_dir: Path) -> dict:
    """A0's effective config with exactly `changes` and the output directory changed."""
    cfg = copy.deepcopy(control)
    for section, fields in changes.items():
        cfg[section].update(fields)
    cfg["train"]["checkpoint_dir"] = str(out_dir)
    before, after = flatten(control), flatten(cfg)
    changed = {k for k in after if before.get(k, object()) != after[k]}
    allowed = {f"{s}.{f}" for s, fields in changes.items() for f in fields}
    allowed.add("train.checkpoint_dir")
    if not changed <= allowed:
        raise AssertionError(f"config changed beyond the arm: {sorted(changed - allowed)}")
    return cfg


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "experiment",
        choices=list(EXPERIMENTS),
        help="Which pre-registered experiment's arms to train.",
    )
    ap.add_argument(
        "--arms",
        nargs="+",
        default=None,
        help="Subset of the experiment's arms. Default: all of them.",
    )
    ap.add_argument(
        "--seeds",
        type=int,
        nargs="+",
        default=list(SEEDS),
        help="Seeds; each must have a finished clean_classical control.",
    )
    ap.add_argument(
        "--dry-run", action="store_true", help="Write and validate the arm configs, then stop."
    )
    args = ap.parse_args()

    from sattsr.config import Config  # validate every config before any run

    arms = EXPERIMENTS[args.experiment]
    chosen = args.arms or list(arms)
    runs = []
    for seed in args.seeds:
        control = torch.load(
            f"checkpoints/clean_classical_s{seed}/best.pt", map_location="cpu", weights_only=False
        )["config"]
        for arm in chosen:
            out_dir = Path(f"checkpoints/{arm}_s{seed}")
            cfg = arm_config(control, arms[arm], out_dir)
            Config.model_validate(cfg)
            path = Path(f"experiments/configs/{arm}_s{seed}.yaml")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8", newline="\n")
            runs.append((arm, seed, path, out_dir))
            print(f"{arm:9} seed {seed:5}: {arms[arm]} -> {out_dir}")
    if args.dry_run:
        return 0

    log_path = Path(f"experiments/sweep_{args.experiment}.json")
    log: list[dict] = json.loads(log_path.read_text(encoding="utf-8")) if log_path.exists() else []
    for i, (arm, seed, path, out_dir) in enumerate(runs, 1):
        if (out_dir / "last.pt").exists():
            print(f"[{i}/{len(runs)}] {arm} s{seed}: last.pt exists, skipped", flush=True)
            continue
        print(f"[{i}/{len(runs)}] {arm} s{seed}", flush=True)
        started = time.time()
        done = subprocess.run(
            [sys.executable, "-m", "sattsr.cli", "train", "-c", str(path)],
            capture_output=True,
            text=True,
        )
        minutes = (time.time() - started) / 60
        tail = (done.stdout or done.stderr).strip().splitlines()[-1:] or [""]
        print(
            f"      {'ok' if done.returncode == 0 else 'FAILED'} in {minutes:.1f} min: "
            f"{tail[0][:150]}",
            flush=True,
        )
        log.append(
            {
                "arm": arm,
                "seed": seed,
                "config": str(path),
                "checkpoint_dir": str(out_dir),
                "returncode": done.returncode,
                "minutes": round(minutes, 2),
            }
        )
        log_path.write_text(json.dumps(log, indent=2), encoding="utf-8")
    failed = [r for r in log if r["returncode"]]
    print(f"\n{len(log) - len(failed)}/{len(log)} runs ok")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
