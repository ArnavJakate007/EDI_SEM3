# Result summaries (GOES-19)

These files were exported from the evaluation reports by [scripts/export_result_summaries.py](../../scripts/export_result_summaries.py). The reports themselves are not published, so the exporter cannot be run from a clone; see [reproducibility](../reproducibility.md).

| Folder | Contents |
|---|---|
| `runs/` | One JSON per model run: status, seed, test weeks, checkpoint hash, mean metrics, intervals and the source report's SHA-256. One further file holds the TV-L1 baseline, where `null` marks a score that is undefined |
| `samples/` | One CSV per run with a row for each triplet and method: MAE, RMSE, PSNR, SSIM, pixel counts |
| `calibration/` | Reliability bins, z-spread and calibration error for the three variance-head seeds, each on 160 test triplets. The `calibration_rerun` runs in `runs/` score the same checkpoints on a different, larger split |

## How the numbers are calculated

- Each triplet is scored on its own; a summary value is the **unweighted mean** of the per-triplet values.
- PSNR uses a fixed range of 150 K.
- Margins are written so that positive means the model is better.
- Intervals are 95% block-bootstrap intervals over ISO weeks (10,000 draws, seed 1337). With 8 to 11 weeks they are indicative.
- The baselines do not always score the same number of pixels as the model; `n_pixels_valid` records the count for each row.

The exporter stops if the per-triplet means differ from the report's summary, if the recomputed linear-blend error differs, or if a recorded interval is not reproduced.

## Per-seed tables

### H1-1min: 1-minute model, 3,273 triplets, 11 weeks

| Seed | MAE margin vs Farneback (K) | PSNR margin vs Farneback (dB) | PSNR margin vs linear (dB) | Weeks won vs Farneback | Checkpoint |
|---|---|---|---|---|---|
| 1337 | +0.190 | +7.45 | +2.54 | 11 of 11 | overwritten, unverifiable |
| 2024 | +0.192 | +7.58 | +2.67 | 11 of 11 | matches |
| 7 | +0.190 | +7.49 | +2.58 | 11 of 11 | matches |

The +0.05 K MAE margin over linear blending was not pre-registered. The pre-registered comparison with linear blending (H2-1min) is on PSNR.

### H1′: 10-minute models on the mesoscale hold-out, 356 triplets, 10 weeks

| Seed | MAE margin vs Farneback (K) | 95% interval | PSNR margin (dB) |
|---|---|---|---|
| 1337 | +0.075 | +0.044 to +0.104 | +0.73 |
| 2024 | +0.076 | +0.046 to +0.105 | +0.75 |
| 7 | +0.079 | +0.049 to +0.107 | +0.76 |

### H1 as run (rejected) and the post-hoc re-run, 160 triplets, 8 weeks

| Seed | MAE margin vs Farneback, as run (K) | 95% interval | Post-hoc re-run (K) |
|---|---|---|---|
| 1337 | +0.081 | +0.066 to +0.095 | +0.081 |
| 2024 | −0.060 | −0.252 to +0.089 | +0.073 |
| 7 | +0.007 | −0.144 to +0.071 | +0.076 |

The re-run corrects a missing-data fill that differed between the model and the baselines. It is a secondary analysis and does not change the H1 verdict.

### Himawari-8 retrain (exploratory, not pre-registered)

These values come from [himawari-sweep-result.md](../himawari-sweep-result.md); no summaries are exported for them.

| Seed | Triplets | MAE margin vs Farneback (K) | PSNR margin (dB) |
|---|---|---|---|
| 1337 | 188 | +0.084 | +0.634 |
| 2024 | 181 | +0.072 | +0.515 |
| 7 | 215 | +0.072 | +0.536 |
