"""Training and validation loops."""

from __future__ import annotations

import logging
import math
import random
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import torch
from torch import Tensor, nn
from torch.optim import Optimizer
from torch.utils.data import DataLoader

from sattsr.config import Config
from sattsr.train.checkpoint import save_checkpoint

log = logging.getLogger(__name__)


def seed_everything(seed: int) -> None:
    """Seed Python, NumPy and torch so a run is reproducible."""
    random.seed(seed)
    np.random.seed(seed % (2**32))
    torch.manual_seed(seed)
    torch.cuda.manual_seed_all(seed)


@dataclass(frozen=True)
class EpochResult:
    """Aggregated metrics for one pass over a loader."""

    loss: float
    components: dict[str, float] = field(default_factory=dict)
    psnr: float = float("nan")
    #: Optimizer steps that actually updated weights, and batches attempted. Equal
    #: except when the AMP scaler skips inf/nan gradients.
    applied_steps: int = 0
    batches: int = 0


def _batch_psnr(pred: Tensor, target: Tensor, mask: Tensor | None = None) -> float:
    """PSNR on the normalised [0, 1] scale, so data_range is 1."""
    err = (pred - target) ** 2
    if mask is not None:
        mse = float((err * mask).sum() / mask.sum().clamp_min(1.0))
    else:
        mse = float(err.mean())
    if mse <= 1e-12:
        return 100.0
    return float(10.0 * math.log10(1.0 / mse))


def _run_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: Optimizer | None,
    device: torch.device,
    *,
    scaler: torch.amp.GradScaler | None,
    grad_clip: float,
) -> EpochResult:
    training = optimizer is not None
    model.train(training)

    totals: dict[str, float] = defaultdict(float)
    psnr_sum = 0.0
    seen = 0
    batches = 0
    applied = 0  # optimizer steps that actually changed the weights

    for batch in loader:
        # Mixed-sensor batches carry per-sample `sensor`/`scan_mode` strings alongside
        # the tensors (see data/loaders.mixed_sensor_collate); those have no .to().
        batch = {
            k: (v.to(device, non_blocking=True) if torch.is_tensor(v) else v)
            for k, v in batch.items()
        }
        n = int(batch["i0"].shape[0])

        with torch.set_grad_enabled(training):
            with torch.autocast(device_type=device.type, enabled=scaler is not None):
                # A dataset configured for classical flow ships it with the batch;
                # passing it is what makes the model use it instead of its own.
                out = model(
                    batch["i0"],
                    batch["i2"],
                    batch["t"],
                    flow_pair=batch.get("flow_pair"),
                )
                loss, parts = criterion(out, batch)

            if training:
                assert optimizer is not None
                batches += 1
                optimizer.zero_grad(set_to_none=True)
                if scaler is not None:
                    scaler.scale(loss).backward()
                    scaler.unscale_(optimizer)
                    nn.utils.clip_grad_norm_(model.parameters(), grad_clip)
                    before = scaler.get_scale()
                    scaler.step(optimizer)
                    scaler.update()
                    # GradScaler silently skips a step whose gradients are inf/nan, and
                    # signals it by lowering the scale. If that happens on every batch
                    # the model never updates while the losses still look plausible --
                    # a 40-epoch run once finished with bit-identical val loss and a
                    # single applied update. Count them so it cannot pass unnoticed.
                    applied += int(scaler.get_scale() >= before)
                else:
                    loss.backward()
                    nn.utils.clip_grad_norm_(model.parameters(), grad_clip)
                    optimizer.step()
                    applied += 1

        for key, value in parts.items():
            totals[key] += value * n
        psnr_sum += (
            _batch_psnr(out["pred"].detach().float(), batch["i1"].float(), batch.get("valid")) * n
        )
        seen += n

    if training and batches:
        if applied == 0:
            log.error(
                "NO optimizer step was applied in %d batch(es): every gradient was "
                "inf/nan and the scaler skipped them all. The model did NOT train. "
                "Check for a loss term that is numerically unsafe in float16, or "
                "disable AMP (train.amp: false).",
                batches,
            )
        elif applied < batches * 0.5:
            log.warning(
                "only %d of %d optimizer steps applied; the rest had inf/nan "
                "gradients and were skipped by the AMP scaler",
                applied,
                batches,
            )

    if seen == 0:
        return EpochResult(loss=float("nan"), components={}, psnr=float("nan"))
    components = {k: v / seen for k, v in totals.items()}
    return EpochResult(
        loss=components["total"],
        components=components,
        psnr=psnr_sum / seen,
        applied_steps=applied,
        batches=batches,
    )


def train_one_epoch(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    optimizer: Optimizer,
    device: torch.device,
    *,
    scaler: torch.amp.GradScaler | None = None,
    grad_clip: float = 1.0,
) -> EpochResult:
    """One optimisation pass over `loader`."""
    return _run_epoch(
        model, loader, criterion, optimizer, device, scaler=scaler, grad_clip=grad_clip
    )


@torch.no_grad()
def validate(
    model: nn.Module, loader: DataLoader, criterion: nn.Module, device: torch.device
) -> EpochResult:
    """One evaluation pass over `loader`."""
    return _run_epoch(model, loader, criterion, None, device, scaler=None, grad_clip=0.0)


def fit(
    model: nn.Module,
    train_loader: DataLoader,
    val_loader: DataLoader,
    criterion: nn.Module,
    optimizer: Optimizer,
    device: torch.device,
    *,
    epochs: int,
    checkpoint_dir: str | Path,
    amp: bool = True,
    config: Config | None = None,
    scheduler: object | None = None,
    on_epoch: Callable[[int, EpochResult, EpochResult], None] | None = None,
    extra: dict | None = None,
) -> Path:
    """Train for `epochs`, tracking the best validation PSNR. Returns the best checkpoint.

    `extra` is stored verbatim in every checkpoint. It carries the provenance a
    checkpoint cannot otherwise answer for: nine runs on disk record a config saying
    `split_block: week` while the script that may have trained them ignored that field
    and split by day, and nothing in the file says which path ran.
    """
    ckpt_dir = Path(checkpoint_dir)
    ckpt_dir.mkdir(parents=True, exist_ok=True)
    model.to(device)

    use_amp = bool(amp and device.type == "cuda")
    scaler = torch.amp.GradScaler(device.type) if use_amp else None
    best_psnr = -float("inf")
    best_path = ckpt_dir / "best.pt"

    for epoch in range(epochs):
        for loader in (train_loader, val_loader):
            dataset = getattr(loader, "dataset", None)
            if hasattr(dataset, "set_epoch"):
                dataset.set_epoch(epoch)

        train_result = train_one_epoch(
            model, train_loader, criterion, optimizer, device, scaler=scaler
        )
        val_result = validate(model, val_loader, criterion, device)
        if scheduler is not None:
            scheduler.step()

        log.info(
            "epoch %d/%d train_loss=%.4f train_psnr=%.2f val_loss=%.4f val_psnr=%.2f",
            epoch + 1,
            epochs,
            train_result.loss,
            train_result.psnr,
            val_result.loss,
            val_result.psnr,
        )

        save_checkpoint(
            ckpt_dir / "last.pt",
            model=model,
            optimizer=optimizer,
            epoch=epoch,
            best_metric=best_psnr,
            config=config,
            extra=extra,
        )
        if val_result.psnr > best_psnr or not best_path.exists():
            best_psnr = max(best_psnr, val_result.psnr)
            save_checkpoint(
                best_path,
                model=model,
                optimizer=optimizer,
                epoch=epoch,
                best_metric=best_psnr,
                config=config,
                extra=extra,
            )

        if on_epoch is not None:
            on_epoch(epoch, train_result, val_result)

    return best_path
