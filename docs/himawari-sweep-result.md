# Himawari-8 sweep result

## Setup

The winning GOES-19 architecture (classical-flow IFNet, same hyperparameters) was
**retrained from scratch on Himawari-8 Band 13 data** using three seeds. No weights
are shared with the GOES-19 checkpoints. The purpose is to test whether the same
architecture learns a good model on a different sensor — not whether GOES-19 weights
transfer without fine-tuning. This is a cross-sensor *architecture* claim.

Config: `configs/paper_himawari_s{seed}.yaml`  
Cadence: 10 minutes  
Grid: 60°E–110°E, 10°S–40°N, 0.05° resolution  
Split: week-blocked stratified (70/10/20 train/val/test)

## Per-seed results

All numbers from `reports/himawari_multiseed/test_clean_s{seed}.json`.

Sign convention: DPSNR = model PSNR - Farneback PSNR (positive = model better). DMAE = model MAE - Farneback MAE (negative = model better).

| Seed | n (test) | Model MAE (K) | Farneback MAE (K) | ΔMAE vs fb (K) | ΔPSNR vs fb (dB) |
|---|---|---|---|---|---|
| 1337 | 188 | 0.9778 | 1.0619 | −0.0842 | +0.634 |
| 2024 | 181 | 1.0750 | 1.1467 | −0.0718 | +0.515 |
| 7    | 215 | 0.9720 | 1.0441 | −0.0721 | +0.536 |
| **mean** | — | — | — | **−0.0760** | **+0.562** |

## Notes

- Higher absolute MAE than GOES-19 1-min task (0.14 K) because Himawari 10-min frames
  have larger thermal displacements and the test region includes active convection.
- No pre-registration document exists for this sweep; it is reported as an exploratory
  replication, not a confirmatory test.
- "Without retraining" in earlier README versions was incorrect. Separate checkpoints
  were trained on Himawari data.
