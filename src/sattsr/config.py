"""Typed configuration for the sattsr pipeline."""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field

Sensor = Literal["goes19", "himawari8", "insat3dr", "insat3ds"]
#: Where the interpolator's initial flow comes from. "classical" expects the
#: flow to be supplied from outside (computed in dataloader workers).
FlowSource = Literal["raft", "classical", "none"]
#: The independent unit a train/val split holds out whole. "week" is stricter and is
#: what a reported result should use: two days in one week usually sit under the same
#: synoptic system, so day-blocking still credits the model for weather it has seen.
SplitBlock = Literal["day", "week"]
#: How whole blocks become train/val/test. "stratified" spreads every split across the
#: archive's full date range; "chronological" trains on the earliest blocks and tests on
#: the latest, which is deployment order but, on a 46-day archive spread over 20 months,
#: also puts the whole test set in a different season.
#: "quota" honours val_fraction and test_fraction exactly; "stratified" does not (one
#: block per split per 5-block stratum, whatever the fractions) and is kept only because
#: every frozen 10-minute manifest was built with it.
SplitOrder = Literal["stratified", "chronological", "quota"]


class _Base(BaseModel):
    model_config = ConfigDict(extra="forbid")


class GridConfig(_Base):
    """Common lat-lon target grid. Defaults cover the INSAT Indian-region disc."""

    lat_min: float = -10.0
    lat_max: float = 40.0
    lon_min: float = 60.0
    lon_max: float = 110.0
    resolution_deg: float = Field(0.05, gt=0.0)


class NormalizationConfig(_Base):
    """Brightness-temperature range used to map Kelvin onto [0, 1]."""

    bt_min: float = 180.0
    bt_max: float = 330.0

    @property
    def data_range(self) -> float:
        """Width of the BT range in Kelvin, used as PSNR/SSIM data_range."""
        return self.bt_max - self.bt_min


class DataConfig(_Base):
    sensor: Sensor
    raw_root: Path
    cache_root: Path
    grid: GridConfig = GridConfig()
    normalization: NormalizationConfig = NormalizationConfig()
    cadence_minutes: float = 10.0
    tolerance_minutes: float = 2.0


class ModelConfig(_Base):
    base_channels: int = 64
    scales: list[int] = [4, 2, 1]
    #: ResBlocks in each IFBlock's body. IFNet holds 86% of the classical model's
    #: parameters and its depth used to be a hard-coded four; it is a knob so the
    #: capacity question can be measured rather than assumed. Four reproduces every
    #: checkpoint trained before the knob existed.
    ifnet_blocks: int = Field(4, ge=1)
    use_raft_init: bool = True
    flow_source: FlowSource = "raft"
    flow_channels: int = 96
    flow_radius: int = 3
    flow_iters: int = 4
    #: Refinement stage. WR-Net measures +2.31 dB on IR from its refine stage over
    #: warp-only, the largest single measured gain in this literature, and the default
    #: here carries one ResBlock against IFNet's twelve. Kept configurable so the
    #: depth can be ablated against the flow source rather than argued about.
    refine_channels: int = 32
    refine_blocks: int = 1
    refine_levels: int = 2
    #: Predict a per-pixel variance alongside the frame (trained with Gaussian NLL).
    variance_head: bool = False


class LossConfig(_Base):
    w_recon: float = 1.0
    w_ssim: float = 0.25
    w_smooth: float = 0.05
    w_consistency: float = 0.10
    w_radiometric: float = 0.05
    #: Gaussian negative log-likelihood on (pred, log_var). When > 0 it replaces the
    #: Charbonnier reconstruction term, which is what makes the variance head learn
    #: anything: NLL is the only objective that rewards an honest variance.
    w_nll: float = 0.0


class TrainConfig(_Base):
    tile_size: int = 256
    tile_overlap: int = 32
    batch_size: int = 8
    lr: float = 2e-4
    weight_decay: float = 1e-5
    epochs: int = 40
    amp: bool = True
    num_workers: int = 4
    seed: int = 1337
    checkpoint_dir: Path = Path("checkpoints")
    val_fraction: float = 0.1
    #: Blocks withheld from BOTH fitting and selection, so a reported number comes from
    #: data nothing ever looked at. Validation alone used to do both jobs, which made
    #: every published figure a fair method comparison and an optimistic absolute at the
    #: same time. 0.0 restores the old two-way behaviour and is only for reproducing a
    #: pre-existing run.
    test_fraction: float = 0.20
    split_block: SplitBlock = "day"
    split_order: SplitOrder = "stratified"
    #: ISO date string -> split name, for blocks a plain quota draw has no way to know
    #: matter more than an average block -- e.g. the only days an archive-wide category
    #: census found carrying an otherwise near-absent weather regime. Only honoured with
    #: split_order="quota" and split_block="day"; empty by default, so every existing
    #: config's split is unaffected.
    split_pinned: dict[str, str] = Field(default_factory=dict)
    #: Extra separation, in minutes, required between a kept sample and the nearest
    #: frame of another split. On the GOES archive each block is a few contiguous hours
    #: a week apart, so block spacing already supplies ~6.8 days and this is a no-op;
    #: it matters for an archive of back-to-back days.
    split_buffer_minutes: float = 0.0
    #: Train on targets anywhere inside the interval rather than only at its midpoint.
    #: The model takes t as an input and threads it through every fusion block, but
    #: every triplet from the default builder places its target halfway, so t is never
    #: taught -- which is why densification bisects recursively instead of predicting
    #: directly. Needs a series sampled finer than the gap.
    continuous_time: bool = False
    #: Interior targets kept per interval; neighbouring frames of a 1-minute series are
    #: nearly the same sample, so taking all of them buys repetition, not coverage.
    continuous_targets: int = 4
    #: Extra gap widths in minutes to train on, widened progressively. Empty keeps the
    #: single cadence gap. Validation always scores every span, never a curriculum.
    curriculum_gaps: list[float] = []
    freeze_prefixes: list[str] = []
    lr_head_multiplier: float = 10.0


class Config(_Base):
    data: DataConfig
    model: ModelConfig = ModelConfig()
    loss: LossConfig = LossConfig()
    train: TrainConfig = TrainConfig()


def load_config(path: str | Path) -> Config:
    """Load and validate a YAML config file."""
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
    return Config.model_validate(raw)


class LoaderConfig(_Base):
    """Batching and tiling knobs shared by every split."""

    batch_size: int = 8
    num_workers: int = 0
    tile_size: int = 256
    val_fraction: float = 0.15
    augment: bool = True
    min_valid_fraction: float = 0.5
    seed: int = 1337
    #: Minimum separation, in minutes, required between any finetune frame and any
    #: held-out rapid-scan frame. 0 checks only exact collisions; a positive value
    #: also rejects near-duplicate scenes minutes apart.
    rapid_scan_guard_minutes: float = 0.0
    #: Give every sensor an equal share of each TRAINING batch. Validation is never
    #: balanced -- its job is to report what the real distribution looks like.
    balance_sensors: bool = True


class SplitsConfig(_Base):
    """Which sensor configs feed which split.

    Paths are config files, so every cache/raw location still comes from a YAML and
    nothing is hard-coded in source.
    """

    pretrain: list[Path] = []
    finetune: list[Path] = []
    rapid_scan_eval: list[Path] = []


class PretrainConfig(_Base):
    """Top-level plan for dataloader construction and pretraining."""

    splits: SplitsConfig = SplitsConfig()
    loader: LoaderConfig = LoaderConfig()
    model: ModelConfig = ModelConfig()
    loss: LossConfig = LossConfig()
    train: TrainConfig = TrainConfig()
    renorm_dir: Path | None = None
    log_csv: Path | None = None


def load_pretrain_config(path: str | Path) -> PretrainConfig:
    """Load and validate the multi-sensor training plan (configs/train.yaml)."""
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
    return PretrainConfig.model_validate(raw)
