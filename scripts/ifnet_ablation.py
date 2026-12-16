"""Score and judge the IFNet ablation, exactly as docs/ifnet-ablation-preregistration.md says.

Two phases. `--score` runs the twelve validation evaluations: the control A0 with both
baselines, each arm model-only on the same triplets, all from `last.pt` -- the
pre-registered primary, so no arm benefits from choosing its best epoch on the split
that then scores it. Without `--score` the reports are analysed.

Written while the arms were still training, and validated on planted effects in
tests/test_ifnet_ablation.py before it saw a real report.

Decision rule, per arm k, with d_k = paired MAE of Ak minus A0 per seed (positive = Ak
worse) and delta = 25% of A0's own paired MAE margin over Farneback, mean over seeds:

  superior       d_k < 0 in every seed
  non-inferior   mean d_k < delta, and no seed's d_k > 2 delta
  inferior       mean d_k >= delta
  inconclusive   mean d_k < delta but some seed's d_k > 2 delta -- a case the
                 pre-registration did not define, reported as such rather than forced
                 into a label

    python scripts/ifnet_ablation.py --score
    python scripts/ifnet_ablation.py
"""

from __future__ import annotations

import argparse
import contextlib
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch

from sattsr.eval.benchmark import compare

ARMS = ("width", "depth", "scales")
SEEDS = (1337, 2024, 7)
REPORTS = Path("reports/ifnet")


def control_ckpt(seed: int, which: str = "last") -> Path:
    return Path(f"checkpoints/clean_classical_s{seed}/{which}.pt")


def arm_ckpt(arm: str, seed: int, which: str = "last") -> Path:
    return Path(f"checkpoints/ifnet_{arm}_s{seed}/{which}.pt")


def finished(ckpt: Path) -> bool:
    p = torch.load(ckpt, map_location="cpu", weights_only=False)
    planned = (p.get("config") or {}).get("train", {}).get("epochs")
    return planned is not None and p.get("epoch", -1) + 1 >= planned


def score(limit: int, device: str) -> int:
    REPORTS.mkdir(parents=True, exist_ok=True)
    jobs = []
    for seed in SEEDS:
        jobs.append(
            (
                f"val_A0_s{seed}.json",
                f"experiments/configs/clean_classical_s{seed}.yaml",
                control_ckpt(seed),
                "model,linear,farneback",
            )
        )
        for arm in ARMS:
            jobs.append(
                (
                    f"val_{arm}_s{seed}.json",
                    f"experiments/configs/ifnet_{arm}_s{seed}.yaml",
                    arm_ckpt(arm, seed),
                    "model",
                )
            )
    for i, (name, cfg, ckpt, methods) in enumerate(jobs, 1):
        out = REPORTS / name
        if out.exists():
            print(f"[{i}/{len(jobs)}] {name}: exists, skipped")
            continue
        if not ckpt.exists() or not finished(ckpt):
            print(f"[{i}/{len(jobs)}] {name}: {ckpt} missing or unfinished, skipped")
            continue
        print(f"[{i}/{len(jobs)}] {name} ({methods})", flush=True)
        done = subprocess.run(
            [
                sys.executable,
                "-m",
                "sattsr.cli",
                "evaluate",
                "-c",
                cfg,
                "--checkpoint",
                str(ckpt),
                "--out",
                str(out),
                "--split",
                "val",
                "--limit",
                str(limit),
                "--methods",
                methods,
                "--device",
                device,
            ],
            capture_output=True,
            text=True,
        )
        if done.returncode:
            print((done.stderr or done.stdout).strip()[-400:])
    return 0


def relabel(samples, as_name: str, *, method: str = "model") -> list[dict]:
    return [dict(s, method=as_name) for s in samples if s["method"] == method]


def judge(d: list[float], delta: float) -> str:
    if all(x < 0 for x in d):
        return "superior"
    if np.mean(d) >= delta:
        return "inferior"
    if max(d) > 2 * delta:
        return "inconclusive"
    return "non-inferior"


def load_samples(path: Path) -> list[dict] | None:
    return json.loads(path.read_text(encoding="utf-8"))["samples"] if path.exists() else None


def analyse(reports: Path) -> dict:
    """Pre-registered validation analysis over whatever complete seeds exist in `reports`."""
    controls = {s: x for s in SEEDS if (x := load_samples(reports / f"val_A0_s{s}.json"))}
    arms = {
        arm: {s: x for s in SEEDS if (x := load_samples(reports / f"val_{arm}_s{s}.json"))}
        for arm in ARMS
    }
    return analyse_samples(controls, arms)


def analyse_h4(reports: Path = Path("reports/h1prime")) -> dict:
    """H4': the same rule over the mesoscale test reports (docs/h1prime-preregistration.md)."""
    controls = {
        s: x for s in SEEDS if (x := load_samples(reports / f"test_clean_classical_s{s}.json"))
    }
    arms = {
        "width": {
            s: x for s in SEEDS if (x := load_samples(reports / f"test_ifnet_width_s{s}.json"))
        }
    }
    return analyse_samples(controls, arms)


def analyse_samples(controls: dict[int, list], arms: dict[str, dict[int, list]]) -> dict:
    """The decision rule, once, for any control/arm report sets.

    One implementation serves the validation ablation and H4', so the rule that was
    validated on planted effects is the rule that judges the test. When the control has
    no advantage over Farneback -- delta at or below zero -- there is nothing left to
    preserve, and every arm is "not evaluable" rather than judged against a margin that
    means nothing.
    """
    out: dict = {"seeds": [], "delta": None, "arms": {}}
    if not controls:
        return out

    margins = []
    for _seed, samples in controls.items():
        iv = compare(samples, metric="mae", a="model", b="farneback")
        margins.append(iv.estimate)
    out["seeds"] = sorted(controls)
    out["a0_margin_over_farneback"] = {
        s: round(m, 4) for s, m in zip(controls, margins, strict=False)
    }
    delta = 0.25 * float(np.mean(margins))
    out["delta"] = delta

    for arm, by_seed in arms.items():
        rows = {}
        for seed, a0 in controls.items():
            arm_samples = by_seed.get(seed)
            if arm_samples is None:
                continue
            a0_times = {s["timestamp"] for s in a0 if s["method"] == "model"}
            arm_times = {s["timestamp"] for s in arm_samples if s["method"] == "model"}
            if a0_times != arm_times:
                rows[seed] = {"error": "arm and control scored different triplets"}
                continue
            merged = relabel(a0, "A0") + relabel(arm_samples, "Ak")
            iv = compare(merged, metric="mae", a="A0", b="Ak")
            rows[seed] = {
                "d": iv.estimate,
                "lo": iv.lo,
                "hi": iv.hi,
                "n": iv.n_samples,
                "weeks": iv.n_blocks,
            }
        d = [r["d"] for r in rows.values() if "d" in r]
        if delta <= 0:
            verdict = "not evaluable"
        elif len(d) == len(SEEDS):
            verdict = judge(d, delta)
        else:
            verdict = "unresolved"
        out["arms"][arm] = {
            "per_seed": rows,
            "mean_d": float(np.mean(d)) if d else None,
            "verdict": verdict,
        }
    return out


def best_val_psnr() -> dict:
    """The free secondary: validation PSNR each best.pt recorded at selection time."""
    table = {}
    for seed in SEEDS:
        row = {}
        for name, ckpt in [("A0", control_ckpt(seed, "best"))] + [
            (arm, arm_ckpt(arm, seed, "best")) for arm in ARMS
        ]:
            if ckpt.exists():
                row[name] = float(
                    torch.load(ckpt, map_location="cpu", weights_only=False)["best_metric"]
                )
        table[seed] = row
    return table


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--score",
        action="store_true",
        help="Run the twelve validation evaluations instead of analysing.",
    )
    ap.add_argument(
        "--h4",
        action="store_true",
        help="Judge H4' on the mesoscale test reports instead of validation.",
    )
    ap.add_argument(
        "--limit", type=int, default=160, help="Validation triplets per arm, pre-registered at 160."
    )
    ap.add_argument("--device", default="auto", help="Passed through to evaluate.")
    ap.add_argument(
        "--reports", type=Path, default=REPORTS, help="Where the validation reports live."
    )
    args = ap.parse_args()
    with contextlib.suppress(Exception):
        sys.stdout.reconfigure(encoding="utf-8")
    if args.score:
        return score(args.limit, args.device)

    res = analyse_h4() if args.h4 else analyse(args.reports)
    if res["delta"] is None:
        print(f"no control reports in {args.reports}")
        return 1
    print(f"seeds: {res['seeds']}")
    print(f"A0 MAE margin over Farneback per seed: {res['a0_margin_over_farneback']}")
    print(f"delta (25% of mean margin): {res['delta']:.4f} K\n")
    for arm, r in res["arms"].items():
        print(
            f"{arm:7} verdict: {r['verdict'].upper():13} mean d = "
            + ("n/a" if r["mean_d"] is None else f"{r['mean_d']:+.4f} K")
        )
        for seed, row in r["per_seed"].items():
            if "d" in row:
                print(
                    f"         seed {seed:5}: d {row['d']:+.4f} K "
                    f"[{row['lo']:+.4f}, {row['hi']:+.4f}]  n={row['n']} weeks={row['weeks']}"
                )
            else:
                print(f"         seed {seed:5}: {row['error']}")
    if args.h4:
        # The secondary below reads VALIDATION checkpoints; printed under a test
        # result it would read as part of it.
        return 0
    print("\nsecondary -- best.pt validation PSNR at selection (dB):")
    for seed, row in best_val_psnr().items():
        print(f"   seed {seed:5}: " + "  ".join(f"{k} {v:.3f}" for k, v in row.items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
