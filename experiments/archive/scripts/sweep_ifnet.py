"""Train the IFNet capacity ablation pre-registered in docs/ifnet-ablation-preregistration.md.

Each arm changes one knob relative to the control A0, the existing
`clean_classical_s{seed}` checkpoints. An ablation is only paired if the arms differ in
that knob and nothing else, so each arm's config is not rebuilt from a YAML file and the
current defaults: it is the **complete effective config stored inside A0's checkpoint**,
with the knob and the checkpoint directory changed, and the script asserts that those
are the only fields it changed. A default that drifted since A0 trained cannot leak in.

Order is seed-major (every arm for 1337, then 2024, then 7), so a partial sweep is still
paired.

    python scripts/sweep_ifnet.py --dry-run
    python scripts/sweep_ifnet.py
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

#: Pre-registered arms: name -> the one ModelConfig field it changes.
ARMS: dict[str, dict] = {
    "width": {"base_channels": 32},
    "depth": {"ifnet_blocks": 2},
    "scales": {"scales": [2, 1]},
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


def arm_config(control: dict, arm: str, out_dir: Path) -> dict:
    """A0's effective config with exactly one model knob and the output dir changed."""
    cfg = copy.deepcopy(control)
    cfg["model"].update(ARMS[arm])
    cfg["train"]["checkpoint_dir"] = str(out_dir)
    changed = {k for k, v in flatten(cfg).items() if flatten(control).get(k, object()) != v}
    allowed = {f"model.{k}" for k in ARMS[arm]} | {"train.checkpoint_dir"}
    if not changed <= allowed:
        raise AssertionError(f"{arm}: config changed beyond the knob: {sorted(changed - allowed)}")
    return cfg


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--arms",
        nargs="+",
        default=list(ARMS),
        choices=list(ARMS),
        help="Which pre-registered arms to train.",
    )
    ap.add_argument(
        "--seeds",
        type=int,
        nargs="+",
        default=list(SEEDS),
        help="Seeds; each must have a finished clean_classical control.",
    )
    ap.add_argument(
        "--dry-run",
        action="store_true",
        help="Write the arm configs and show what differs, then stop.",
    )
    args = ap.parse_args()

    runs = []
    for seed in args.seeds:
        control_ckpt = Path(f"checkpoints/clean_classical_s{seed}/best.pt")
        payload = torch.load(control_ckpt, map_location="cpu", weights_only=False)
        control = payload["config"]
        for arm in args.arms:
            out_dir = Path(f"checkpoints/ifnet_{arm}_s{seed}")
            cfg = arm_config(control, arm, out_dir)
            path = Path(f"experiments/configs/ifnet_{arm}_s{seed}.yaml")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(yaml.safe_dump(cfg, sort_keys=False), encoding="utf-8", newline="\n")
            runs.append((arm, seed, path, out_dir))
            print(f"{arm:7} seed {seed:5}: {ARMS[arm]}  -> {out_dir}")
    if args.dry_run:
        return 0

    log: list[dict] = []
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
        Path("experiments/sweep_ifnet.json").write_text(json.dumps(log, indent=2), encoding="utf-8")
    failed = [r for r in log if r["returncode"]]
    print(f"\n{len(log) - len(failed)}/{len(log)} runs ok")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
