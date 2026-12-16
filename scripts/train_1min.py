"""Train a classical-flow 1-minute interpolation arm on GOES-19.

This is the Task 3 training script for the H1-1min sprint. It loads
configs/paper_classical_1min.yaml, overrides the seed and checkpoint_dir,
and runs the standard fit() loop. Run one invocation per seed.

    python scripts/train_1min.py --seed 1337 --device cuda
    python scripts/train_1min.py --seed 2024 --device cuda
    python scripts/train_1min.py --seed 7    --device cuda

Add --smoke for a 1-epoch, 4-triplet CPU run used by the pytest smoke test.
"""

from __future__ import annotations

import argparse
import logging
from datetime import timedelta
from pathlib import Path

import torch
from torch.utils.data import DataLoader

from sattsr.cli import _cached_refs, _train_val, training_provenance
from sattsr.config import load_config
from sattsr.data.dataset import TripletDataset
from sattsr.data.triplets import build_triplets
from sattsr.losses.composite import CompositeLoss
from sattsr.models.interpolator import build_model
from sattsr.train.loop import fit, seed_everything

log = logging.getLogger("train_1min")

MANIFEST = Path("experiments/manifests/split_1min_v1.csv")
CONFIG = Path("configs/paper_classical_1min.yaml")


def resolve_device(name: str) -> torch.device:
    if name == "auto":
        return torch.device("cuda" if torch.cuda.is_available() else "cpu")
    return torch.device(name)


def main() -> None:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--config", default=str(CONFIG), type=Path, help="YAML config path")
    ap.add_argument("--seed", type=int, default=1337, help="Random seed (sets init and split)")
    ap.add_argument("--epochs", type=int, default=None, help="Override config epoch count")
    ap.add_argument("--batch-size", type=int, default=None, help="Override config batch size")
    ap.add_argument("--device", default="auto", help="cuda / cpu / auto")
    ap.add_argument("--num-workers", type=int, default=4, help="DataLoader worker count")
    ap.add_argument("--smoke", action="store_true", help="1 epoch, 4 triplets, for CI smoke test")
    args = ap.parse_args()

    logging.basicConfig(
        level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s"
    )

    cfg = load_config(args.config)
    cfg.train.seed = args.seed
    cfg.train.checkpoint_dir = Path(f"checkpoints/paper_classical_1min_s{args.seed}")
    if args.epochs is not None:
        cfg.train.epochs = args.epochs
    if args.batch_size is not None:
        cfg.train.batch_size = args.batch_size
    if args.smoke:
        cfg.train.epochs = 1
        cfg.train.batch_size = 1
    cfg.train.num_workers = args.num_workers if not args.smoke else 0

    dev = resolve_device(args.device)
    seed_everything(cfg.train.seed)

    # Derive train/val triplets from config (same deterministic split as frozen manifest).
    refs = _cached_refs(cfg)
    all_triplets = build_triplets(
        refs,
        step=timedelta(minutes=cfg.data.cadence_minutes),
        tolerance=timedelta(minutes=cfg.data.tolerance_minutes),
    )
    train_triplets, val_triplets = _train_val(cfg, all_triplets)
    if not train_triplets:
        raise SystemExit("no training triplets found in manifest")

    if args.smoke:
        train_triplets = train_triplets[:4]
        val_triplets = val_triplets[:2] or train_triplets[:2]

    def make_ds(items, augment: bool) -> TripletDataset:
        return TripletDataset(
            items,
            cfg.data.normalization,
            cfg.train.tile_size,
            augment=augment,
            seed=cfg.train.seed,
            with_flow=cfg.model.flow_source == "classical",
        )

    train_ds = make_ds(train_triplets, augment=True)
    val_ds = make_ds(val_triplets, augment=False)

    common = {"num_workers": cfg.train.num_workers, "pin_memory": False}
    train_loader = DataLoader(train_ds, batch_size=cfg.train.batch_size, shuffle=True, **common)
    val_loader = DataLoader(val_ds, batch_size=cfg.train.batch_size, shuffle=False, **common)

    model = build_model(cfg.model)
    optimizer = torch.optim.AdamW(
        model.parameters(), lr=cfg.train.lr, weight_decay=cfg.train.weight_decay
    )

    best = fit(
        model,
        train_loader,
        val_loader,
        CompositeLoss(cfg.loss),
        optimizer,
        dev,
        epochs=cfg.train.epochs,
        checkpoint_dir=cfg.train.checkpoint_dir,
        amp=cfg.train.amp and not args.smoke,
        config=cfg,
        extra=training_provenance(cfg),
    )
    print(f"best checkpoint: {best}")


if __name__ == "__main__":
    main()
