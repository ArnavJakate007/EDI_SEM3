# INSAT fine-tune result (first real run)

**2026-12-03.** First non-smoke fine-tune of the GOES-trained classical model on real
INSAT-3DR L1C Mercator data, scored on a pre-registered, held-out test split.

## Setup

- **Data**: 20 days (Phase 1 + Phase 2 of `experiments/insat_plan.json`), 852 raw
  files, fetched and verified (`scripts/verify_insat_download.py`), cached through the
  Mercator-aware reader (`src/sattsr/io/insat.py`) onto a 0.05 deg lat/lon grid.
- **Split**: whole days assigned by `scripts/freeze_insat_split.py` before any day was
  scored -- quota order, val 20%, test 20%, seed 1337 -- recorded in
  `experiments/manifests/insat_days_v1.json`. Confirmed by direct comparison that the
  live config (`configs/insat.yaml`) rebuilds the identical day assignment from cache.
  12 train / 4 val / 4 test days -> 454 / 161 / 130 triplets.
- **Starting checkpoint**: `checkpoints/clean_classical_s1337/best.pt`, the documented
  GOES-trained classical arm (docs/evaluation-audit.md).
- **Fine-tune**: `configs/insat.yaml` -- classical flow, no frozen layers (full
  fine-tune; the old `freeze_prefixes` matched nothing on this arm, see commit history),
  10 epochs, lr 5e-5, head LR multiplier 10x. Val PSNR moved 30.60 -> 30.75 dB over the
  10 epochs -- flat, not a strong learning curve.
- **Checkpoint**: `checkpoints/insat/best.pt`.

## Result (test split, 130 triplets, never trained on or selected on)

| method                | MAE (K) | RMSE (K) | PSNR (dB) | SSIM  |
|------------------------|--------:|---------:|----------:|------:|
| **model (fine-tuned)** | **3.11**| **5.18** | **29.45** | **0.823** |
| farneback              | 3.23    | 5.39     | 29.10     | 0.810 |
| linear                 | 4.12    | 6.89     | 26.95     | 0.724 |

The fine-tuned model beats both baselines on every metric, but the margin over
Farneback is modest (~0.35 dB PSNR, ~0.01 SSIM) -- consistent with the flat val curve
above. This is a positive first cross-sensor result, not a dramatic one: it shows the
GOES-trained architecture transfers and a short fine-tune helps, not that the gap over
classical optical flow is large. No hyperparameter sweep, no ablation, and no comparison
against zero-shot (no fine-tune at all) has been run yet -- those would sharpen what
"helps" means here.

## Honesty notes

- 10 epochs, no early-stopping tuning, no LR search: these are reasonable defaults
  carried over from the GOES config, not tuned for INSAT.
- Train/val/test days were frozen before this run; nothing here was chosen after
  seeing scores.
- `n_scored == n_available == 130` for every method, so this is the whole test split,
  not a truncated subset.
