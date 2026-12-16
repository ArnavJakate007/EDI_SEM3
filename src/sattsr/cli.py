"""Command line entry points."""

from __future__ import annotations

import logging
from datetime import date, timedelta
from pathlib import Path

import torch
import typer
from torch.utils.data import DataLoader

from sattsr.config import Config, load_config
from sattsr.data.dataset import TripletDataset
from sattsr.data.index import (
    FrameRef,
    build_index,
    load_or_scan_index,
    prepare_cache,
    save_index,
)
from sattsr.data.prune import prune_verified_raw, subsample_index
from sattsr.data.splits import SPLIT_NAMES, sample_id, split_triplets_three_way
from sattsr.data.triplets import (
    build_triplets,
    build_triplets_any_t,
    build_triplets_multi,
    split_triplets,
)
from sattsr.eval.report import DEFAULT_METHODS, KNOWN_METHODS, evaluate_triplets, write_report
from sattsr.geo.grid import TargetGrid
from sattsr.infer.pipeline import run_inference
from sattsr.infer.validation import render_validation_frames
from sattsr.io.registry import get_reader
from sattsr.losses.composite import CompositeLoss
from sattsr.models.interpolator import build_model
from sattsr.train.checkpoint import load_checkpoint
from sattsr.train.finetune import prepare_finetune
from sattsr.train.loop import fit, seed_everything
from sattsr.viz.frames import render_run_animations, render_run_frames

app = typer.Typer(add_completion=False, help="Cross-sensor temporal super resolution.")

ConfigOpt = typer.Option(
    ..., "--config", "-c", exists=True, dir_okay=False, help="Path to a YAML config file."
)
DeviceOpt = typer.Option("auto", "--device", help="auto, cpu, cuda or cuda:N.")


def resolve_device(name: str) -> torch.device:
    """Resolve a device string, preferring CUDA when `auto` and it is available."""
    if name == "auto":
        return torch.device("cuda" if torch.cuda.is_available() else "cpu")
    return torch.device(name)


log = logging.getLogger(__name__)


def _cached_refs(config: Config, *, progress: bool = False) -> list[FrameRef]:
    """Frame references for this sensor: whatever is cached, plus anything new in raw.

    Used to short-circuit to the cache the moment it held anything at all -- which
    broke on a phased fetch: five INSAT days cached, 166 more days of raw landed
    later, and a second `prepare` returned the original 44 frames unchanged, never
    looking at the new raw files. `prepare_cache` already skips any file whose cache
    destination exists, so re-scanning raw costs one `dest.exists()` check per
    already-done file and is cheap even when nothing changed; it is no longer treated
    as a reason to skip raw entirely.

    Raw is still allowed to be empty or gone -- some other process may have deleted it
    after caching (`sattsr.data.prepare`'s own `delete_raw`, not anything this CLI
    triggers) -- so a cache entry whose raw file is no longer present is kept rather
    than dropped, and an entirely empty raw tree falls back to the cache as before.
    """
    reader = get_reader(config.data.sensor)
    grid = TargetGrid.from_config(config.data.grid)
    raw_index = build_index(reader, config.data.raw_root)
    if not raw_index:
        cached = load_or_scan_index(config.data.cache_root, config.data.sensor)
        if cached:
            log.info(
                "raw tree empty; using %d cached frame(s) from %s",
                len(cached),
                config.data.cache_root,
            )
        return cached

    from_raw = prepare_cache(reader, raw_index, grid, config.data.cache_root, progress=progress)
    seen = {r.timestamp for r in from_raw}
    cached = load_or_scan_index(config.data.cache_root, config.data.sensor)
    merged = from_raw + [r for r in cached if r.timestamp not in seen]
    return sorted(merged, key=lambda r: r.timestamp)


def three_way_split(config: Config, triplets):
    """The config's train/val/test assignment, or None when a test split is disabled.

    Block assignment depends only on the block keys, the seed, the fractions and the
    order -- never on which triplet builder produced the samples -- so training and
    evaluation derive the same assignment from the same config without having to share
    a triplet list. `tests/test_evaluate_split.py` checks that rather than trusting it.
    """
    if config.train.test_fraction <= 0.0:
        return None
    try:
        return _three_way(config, triplets)
    except ValueError as exc:
        # An archive too small to carry three blocks cannot have an untouched test
        # split, and pretending otherwise would be worse than saying so. Small
        # fixtures and single-day smoke runs land here.
        log.warning("no test split: %s", exc)
        return None


def _resolve_pinned(config: Config) -> dict[object, str] | None:
    """Config's `split_pinned` (ISO date strings) as block keys, or None if unset."""
    if not config.train.split_pinned:
        return None
    if config.train.split_block != "day":
        raise ValueError("split_pinned requires split_block='day'")
    return {date.fromisoformat(k): v for k, v in config.train.split_pinned.items()}


def _three_way(config: Config, triplets):
    return split_triplets_three_way(
        triplets,
        val_fraction=config.train.val_fraction,
        test_fraction=config.train.test_fraction,
        seed=config.train.seed,
        block=config.train.split_block,
        buffer_minutes=config.train.split_buffer_minutes,
        order=config.train.split_order,
        pinned=_resolve_pinned(config),
    )


def _train_val(config: Config, triplets) -> tuple[list, list]:
    """Fitting and selection samples. The test blocks are not returned from here.

    Training must be unable to reach the test split even by accident, so this returns
    two lists and the third is simply absent rather than filtered downstream.
    """
    split = three_way_split(config, triplets)
    if split is not None:
        return split.train, split.val
    train_t, val_t = split_triplets(
        triplets,
        val_fraction=config.train.val_fraction,
        seed=config.train.seed,
        block=config.train.split_block,
    )
    if not val_t:  # single-day dataset: hold out the tail
        cut = max(1, int(len(train_t) * 0.8))
        train_t, val_t = train_t[:cut], train_t[cut:] or train_t[-1:]
    return train_t, val_t


def build_datasets(config: Config) -> tuple[TripletDataset, TripletDataset]:
    """Cache-backed training and validation datasets, split by whole day or week."""
    refs = _cached_refs(config)
    gaps = config.train.curriculum_gaps or [config.data.cadence_minutes]
    if config.train.continuous_time:
        triplets = []
        for g in gaps:
            triplets += build_triplets_any_t(
                refs,
                span=timedelta(minutes=2 * g),
                tolerance=timedelta(minutes=config.data.tolerance_minutes),
                max_targets=config.train.continuous_targets,
                seed=config.train.seed,
            )
    else:
        triplets = build_triplets_multi(
            refs,
            steps=[timedelta(minutes=g) for g in gaps],
            tolerance=timedelta(minutes=config.data.tolerance_minutes),
        )
    if not triplets:
        raise typer.BadParameter(
            "no triplets could be formed; check cadence_minutes and the input directory"
        )
    train_t, val_t = _train_val(config, triplets)

    def make(items: list, augment: bool) -> TripletDataset:
        return TripletDataset(
            items,
            config.data.normalization,
            config.train.tile_size,
            augment=augment,
            seed=config.train.seed,
            with_flow=config.model.flow_source == "classical",
            # Only training widens its gaps; validation scores every span on every
            # epoch, otherwise the curve measures a moving population, not progress.
            curriculum=augment and len(gaps) > 1,
            curriculum_epochs=config.train.epochs,
        )

    return make(train_t, True), make(val_t, False)


def _loaders(config: Config) -> tuple[DataLoader, DataLoader]:
    train_ds, val_ds = build_datasets(config)
    common = {"num_workers": config.train.num_workers, "pin_memory": False}
    return (
        DataLoader(train_ds, batch_size=config.train.batch_size, shuffle=True, **common),
        DataLoader(val_ds, batch_size=config.train.batch_size, shuffle=False, **common),
    )


@app.callback()
def main(verbose: bool = typer.Option(False, "--verbose", "-v")) -> None:
    """Configure logging for every command."""
    logging.basicConfig(
        level=logging.DEBUG if verbose else logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )


@app.command()
def prepare(config: Path = ConfigOpt) -> None:
    """Discover raw files and build the regridded frame cache."""
    cfg = load_config(config)
    refs = _cached_refs(cfg, progress=True)
    index_path = Path(cfg.data.cache_root) / "index.json"
    save_index(refs, index_path)
    typer.echo(f"cached {len(refs)} frames; index at {index_path}")


def training_provenance(config: Config) -> dict:
    """What a checkpoint needs to record about the data it was fitted to.

    Nine checkpoints on disk carry a config saying `split_block: week` while a script
    that may have trained them called `split_triplets` without that argument and split
    by day. Nothing in the file distinguishes the two, so the runs cannot be described
    with confidence and have to be retrained instead. This stops that recurring: the
    split the loader actually built is written into the checkpoint, not the field that
    was supposed to produce it.
    """
    refs = _cached_refs(config)
    triplets = build_triplets(
        refs,
        step=timedelta(minutes=config.data.cadence_minutes),
        tolerance=timedelta(minutes=config.data.tolerance_minutes),
    )
    three = three_way_split(config, triplets)
    return {
        "git_commit": _git_commit(),
        "has_test_split": three is not None,
        "split_counts": three.counts if three is not None else None,
        "split_config": {
            "block": config.train.split_block,
            "order": config.train.split_order,
            "seed": config.train.seed,
            "val_fraction": config.train.val_fraction,
            "test_fraction": config.train.test_fraction,
            "buffer_minutes": config.train.split_buffer_minutes,
            "pinned": config.train.split_pinned,
        },
        "train_digest": _split_digest(three, "train", config),
        "test_digest": _split_digest(three, "test", config),
    }


def _split_digest(three, name: str, config: Config) -> str | None:
    """Hash of a split's sample ids, so two runs can be shown to share a split."""
    import hashlib

    if three is None:
        return None
    ids = sorted(sample_id(tri, config.data.sensor) for tri in three[name])
    return hashlib.sha256("\n".join(ids).encode()).hexdigest()


@app.command()
def train(config: Path = ConfigOpt, device: str = DeviceOpt) -> None:
    """Pretrain the interpolator on the configured sensor."""
    cfg = load_config(config)
    seed_everything(cfg.train.seed)
    dev = resolve_device(device)

    model = build_model(cfg.model)
    train_loader, val_loader = _loaders(cfg)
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
        amp=cfg.train.amp,
        config=cfg,
        extra=training_provenance(cfg),
    )
    typer.echo(f"best checkpoint: {best}")


@app.command()
def finetune(
    config: Path = ConfigOpt,
    checkpoint: Path = typer.Option(..., "--checkpoint", exists=True, dir_okay=False),
    device: str = DeviceOpt,
) -> None:
    """Adapt a pretrained model to another sensor with partial freezing."""
    cfg = load_config(config)
    seed_everything(cfg.train.seed)
    dev = resolve_device(device)

    model = build_model(cfg.model)
    load_checkpoint(checkpoint, model, map_location=str(dev), strict=False)
    optimizer = prepare_finetune(model, cfg.train)

    train_loader, val_loader = _loaders(cfg)
    best = fit(
        model,
        train_loader,
        val_loader,
        CompositeLoss(cfg.loss),
        optimizer,
        dev,
        epochs=cfg.train.epochs,
        checkpoint_dir=cfg.train.checkpoint_dir,
        amp=cfg.train.amp,
        config=cfg,
        extra=training_provenance(cfg),
    )
    typer.echo(f"fine-tuned checkpoint: {best}")


def evaluation_triplets(config: Config, *, split: str = "test"):
    """Triplets to score on. Defaults to the split nothing has ever selected on.

    This used to build from every cached frame with no split at all, so a 60-triplet
    run scored 53 the model had trained on. The baselines do not train, so their
    numbers were unaffected and the model's were inflated -- every margin over a
    baseline measured that way was optimistic by an unknown amount.

    Fixing that moved scoring onto the validation split, which was an improvement and
    still not a final estimate: validation also picked `best.pt`, so a number from it
    is a fair comparison between methods on unseen frames and an optimistic absolute
    at the same time. "test" is the third split, withheld from fitting and from
    selection, and it is the only one a reported figure should come from.

    "all" scores the whole archive including trained frames. It is a diagnostic and
    never a reported number.
    """
    if split not in (*SPLIT_NAMES, "all"):
        raise ValueError(f"split must be one of {(*SPLIT_NAMES, 'all')}, got {split!r}")
    refs = _cached_refs(config)
    triplets = build_triplets(
        refs,
        step=timedelta(minutes=config.data.cadence_minutes),
        tolerance=timedelta(minutes=config.data.tolerance_minutes),
    )
    if split == "all":
        return triplets

    three = three_way_split(config, triplets)
    if three is not None:
        chosen = three[split]
        if not chosen:
            raise typer.BadParameter(
                f"the {split} split is empty for this config; the archive has too few "
                f"{config.train.split_block} blocks to support it"
            )
        return chosen

    # No test split is available (archive too small, or test_fraction disabled). Fall
    # back to validation rather than to everything, and refuse to call it "test":
    # silently serving a different population under the asked-for name is how the
    # original leak survived six weeks of reported numbers.
    _, held = split_triplets(
        triplets,
        val_fraction=config.train.val_fraction,
        seed=config.train.seed,
        block=config.train.split_block,
    )
    if split == "test" and held:
        raise typer.BadParameter(
            "no test split exists for this config (test_fraction is 0, or the archive "
            "has fewer than 3 blocks). Pass --split val to score on validation, and "
            "report it as validation evidence rather than a final estimate."
        )
    return held or triplets


def _git_commit() -> str | None:
    """The working tree's commit, with a marker when the tree is dirty.

    Recorded rather than assumed because two numbers in this project turned out to
    have come from different code: nine checkpoints were trained before the refiner
    gained its seventh input channel, and nothing in their reports said so.
    """
    import subprocess

    try:
        head = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=10,
            check=True,
        ).stdout.strip()
        dirty = subprocess.run(
            ["git", "status", "--porcelain"],
            capture_output=True,
            text=True,
            timeout=10,
            check=True,
        ).stdout.strip()
    except Exception:  # not a repo, no git, timeout
        return None
    return f"{head}-dirty" if dirty else head


def _sha256_file(path: Path) -> str:
    import hashlib

    digest = hashlib.sha256()
    with Path(path).open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            digest.update(chunk)
    return digest.hexdigest()


def evaluation_provenance(
    config: Config, *, checkpoint: Path, split: str, n_scored: int, n_available: int
) -> dict:
    """Everything needed to tell whether two reported numbers are comparable.

    The sample digest is the important field: it is a hash of the scored samples'
    timestamp-derived ids, so a report measured on a different population can be
    *told apart* from one measured on this population rather than assumed to match.
    """
    import hashlib

    refs = _cached_refs(config)
    triplets = build_triplets(
        refs,
        step=timedelta(minutes=config.data.cadence_minutes),
        tolerance=timedelta(minutes=config.data.tolerance_minutes),
    )
    three = three_way_split(config, triplets)
    counts = three.counts if three is not None else None
    scored = three[split] if three is not None and split in SPLIT_NAMES else triplets
    ids = sorted(sample_id(tri, config.data.sensor) for tri in scored)
    return {
        "git_commit": _git_commit(),
        "checkpoint_sha256": _sha256_file(checkpoint),
        "split": split,
        "split_is_reportable": split == "test",
        "split_counts": counts,
        "split_config": {
            "block": config.train.split_block,
            "order": config.train.split_order,
            "seed": config.train.seed,
            "val_fraction": config.train.val_fraction,
            "test_fraction": config.train.test_fraction,
            "buffer_minutes": config.train.split_buffer_minutes,
            "pinned": config.train.split_pinned,
        },
        "sample_digest": hashlib.sha256("\n".join(ids).encode()).hexdigest(),
        "n_available": n_available,
        "n_scored": n_scored,
        "truncated": n_scored < n_available,
    }


@app.command()
def evaluate(
    config: Path = ConfigOpt,
    checkpoint: Path = typer.Option(..., "--checkpoint", exists=True, dir_okay=False),
    out: Path = typer.Option(Path("reports/report.json"), "--out"),
    device: str = DeviceOpt,
    limit: int | None = typer.Option(None, "--limit"),
    split: str = typer.Option(
        "test",
        "--split",
        help="Which split to score: test (nothing selected on it), val (chose the "
        "checkpoint, so optimistic), train, or all. Only test is reportable.",
    ),
    score_all: bool = typer.Option(
        False,
        "--score-all",
        help="Deprecated alias for --split all. Scores frames the model trained on; "
        "diagnostic only, never a reported number.",
    ),
    methods: str = typer.Option(
        ",".join(DEFAULT_METHODS),
        "--methods",
        help="Comma-separated methods to score. Baselines do not depend on the "
        "checkpoint, so an ablation can score them once and its other arms "
        "model-only on the same triplets.",
    ),
) -> None:
    """Score the model against both baselines on a named, independent split."""
    cfg = load_config(config)
    dev = resolve_device(device)
    chosen = "all" if score_all else split
    wanted = [m.strip() for m in methods.split(",") if m.strip()]
    unknown = [m for m in wanted if m not in KNOWN_METHODS]
    if not wanted or unknown:
        raise typer.BadParameter(
            f"--methods must name some of {', '.join(sorted(KNOWN_METHODS))}; got {methods!r}"
        )

    model = build_model(cfg.model)
    load_checkpoint(checkpoint, model, map_location=str(dev))
    model.eval().to(dev)

    triplets = evaluation_triplets(cfg, split=chosen)
    if chosen != "test":
        typer.secho(
            f"scoring the {chosen!r} split: not a final generalisation estimate",
            fg=typer.colors.YELLOW,
        )
    results = evaluate_triplets(
        model,
        triplets,
        device=dev,
        norm=cfg.data.normalization,
        tile_size=cfg.train.tile_size,
        tile_overlap=cfg.train.tile_overlap,
        limit=limit,
        progress=True,
        methods=wanted,
    )
    report = write_report(
        out,
        results,
        run_id=out.parent.name,
        config_summary={
            "sensor": cfg.data.sensor,
            "checkpoint": str(checkpoint),
            # Provenance travels with the number, so a figure can be traced to the
            # code, the weights and the sample list that produced it instead of to a
            # filename. The leak was undetectable from a report for exactly this
            # reason: nothing in it said which frames had been scored.
            # n_scored counts TRIPLETS. `results` holds one row per triplet per
            # method, so len(results) was 3x the triplet count: the first six test
            # reports recorded 480 scored against 468 available and therefore
            # truncated=False, on runs that scored 160 of 468. Each row carries its
            # triplet's target time, unique per triplet, so the distinct times are
            # the count.
            "provenance": evaluation_provenance(
                cfg,
                checkpoint=checkpoint,
                split=chosen,
                n_scored=len({r.timestamp for r in results}),
                n_available=len(triplets),
            ),
        },
    )
    for method, metrics in report["summary"]["overall"].items():
        typer.echo(f"{method:>10}  psnr={metrics.get('psnr')}  ssim={metrics.get('ssim')}")


@app.command()
def infer(
    config: Path = ConfigOpt,
    checkpoint: Path = typer.Option(..., "--checkpoint", exists=True, dir_okay=False),
    input_dir: Path = typer.Option(..., "--input", exists=True, file_okay=False),
    out: Path = typer.Option(..., "--out"),
    factor: int = typer.Option(2, "--factor", help="2 halves the interval, 4 quarters it."),
    device: str = DeviceOpt,
    limit: int | None = typer.Option(None, "--limit"),
    from_cache: bool = typer.Option(
        False,
        "--from-cache",
        help="Read regridded frames from the .npy cache instead of raw granules. "
        "Required once --delete-raw-after-cache has reclaimed the raw files, "
        "and faster regardless since no reader or regridding is needed.",
    ),
    holdout: bool = typer.Option(
        False,
        "--holdout",
        help="Validation run: give the model only every FACTOR-th frame and keep the "
        "skipped observations as per-pixel ground truth (writes validation.nc).",
    ),
) -> None:
    """Densify a series of observations and write a flagged NetCDF product."""
    cfg = load_config(config)
    manifest = run_inference(
        cfg,
        input_dir=input_dir,
        output_dir=out,
        checkpoint=checkpoint,
        factor=factor,
        device=resolve_device(device),
        limit=limit,
        from_cache=from_cache,
        holdout=holdout,
    )
    typer.echo(
        f"{manifest.n_original} observed + {manifest.n_synthetic} synthesized frames "
        f"at {manifest.output_cadence_minutes} min -> {out}"
    )


@app.command()
def render(
    run: Path = typer.Option(..., "--run", exists=True, file_okay=False),
    fps: int = typer.Option(6, "--fps"),
) -> None:
    """Render a run's PNG frames and both time-lapse animations."""
    frames = render_run_frames(run)
    animations = render_run_animations(run, fps=fps)
    references = render_validation_frames(run)
    typer.echo(
        f"{len(frames)} frames; animations: {', '.join(sorted(animations))}"
        + (f"; {references} truth/Farneback frames" if references else "")
    )


@app.command()
def serve(
    runs_dir: Path = typer.Option(Path("runs"), "--runs-dir"),
    cache_dir: Path = typer.Option(
        Path("cache"),
        "--cache-dir",
        help="Preprocessing cache the ingest monitor reads its status from.",
    ),
    dmw_dir: Path = typer.Option(
        Path("data/dmw/goes19"),
        "--dmw-dir",
        help="NOAA operational winds (ABI-L2-DMW) the derived winds are compared with. "
        "Fetch them with scripts/fetch_dmw.py.",
    ),
    host: str = typer.Option("127.0.0.1", "--host"),
    port: int = typer.Option(8000, "--port"),
) -> None:
    """Serve the comparison dashboard."""
    import uvicorn

    from web.app import create_app

    uvicorn.run(create_app(runs_dir, cache_dir=cache_dir, dmw_dir=dmw_dir), host=host, port=port)


@app.command()
def prune(
    config: Path = ConfigOpt,
    keep_every: int = typer.Option(
        1, "--keep-every", help="Keep every Nth frame; 1 keeps all of them."
    ),
    yes: bool = typer.Option(
        False, "--yes", help="Actually delete. Without this nothing is removed."
    ),
) -> None:
    """Bound storage by subsampling the archive and deleting verified raw files."""
    cfg = load_config(config)
    reader = get_reader(cfg.data.sensor)
    refs = subsample_index(build_index(reader, cfg.data.raw_root), keep_every=keep_every)

    removed, skipped = prune_verified_raw(refs, cfg.data.cache_root, dry_run=not yes)
    verb = "removed" if yes else "would remove"
    typer.echo(f"{verb} {len(removed)} raw files; {len(skipped)} skipped (not yet cached)")
    if not yes and removed:
        typer.echo("re-run with --yes to delete")


@app.command("fetch-goes")
def fetch_goes(
    dest: Path = typer.Option(..., "--dest"),
    day: str = typer.Option(..., "--day", help="YYYY-MM-DD"),
    start_hour: int = typer.Option(0, "--start-hour"),
    end_hour: int = typer.Option(6, "--end-hour"),
    every: int = typer.Option(1, "--every", help="Keep every Nth file (3 -> 30 min cadence)."),
    max_files: int | None = typer.Option(None, "--max-files"),
) -> None:
    """Download GOES-19 ABI Channel 13 files from the NOAA public bucket."""
    from sattsr.data.download import fetch_goes_c13

    paths = fetch_goes_c13(
        dest,
        day=date.fromisoformat(day),
        hours=range(start_hour, end_hour),
        every=every,
        max_files=max_files,
        progress=True,
    )
    typer.echo(f"downloaded {len(paths)} files to {dest}")


if __name__ == "__main__":
    app()
