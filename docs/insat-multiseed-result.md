# INSAT multi-seed replication result

Seeds fully scored: [7, 1337, 2024]. Missing: none.

Pre-registered before test evaluation; fine-tuning began earlier (checkpoint mtime 2026-12-05 15:58 IST; fine-tune duration ~10.9 min → training start ≈ 15:47 IST; pre-registration commit `8d4e2a92` at 15:49 IST).

## H1-INSAT — fine-tuned model vs Farneback, per seed

| seed | triplets | days | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|
| 7 | 403 | 10 | +0.107 [+0.078, +0.135] | +0.201 [+0.170, +0.233] | +0.374 [+0.346, +0.399] | +0.0131 [+0.0104, +0.0159] |
| 1337 | 378 | 10 | +0.123 [+0.096, +0.154] | +0.216 [+0.183, +0.253] | +0.365 [+0.342, +0.391] | +0.0135 [+0.0110, +0.0163] |
| 2024 | 386 | 10 | +0.112 [+0.083, +0.142] | +0.211 [+0.169, +0.253] | +0.368 [+0.323, +0.409] | +0.0115 [+0.0087, +0.0144] |

## H2-INSAT — fine-tuning vs zero-shot, paired within each seed

| seed | n | days | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|
| 7 | 403 | 10 | +0.101 [+0.075, +0.128] | +0.223 [+0.188, +0.258] | +0.403 [+0.376, +0.426] | +0.0114 [+0.0089, +0.0139] |
| 1337 | 378 | 10 | +0.115 [+0.090, +0.142] | +0.231 [+0.197, +0.266] | +0.384 [+0.360, +0.409] | +0.0112 [+0.0090, +0.0136] |
| 2024 | 386 | 10 | +0.109 [+0.081, +0.137] | +0.233 [+0.196, +0.271] | +0.404 [+0.380, +0.428] | +0.0100 [+0.0074, +0.0127] |

### Across seeds (H2-INSAT)

| metric | per-seed deltas | mean | sd | sign test |
|---|---|---|---|---|
| mae | +0.101, +0.115, +0.109 | +0.108 | 0.007 | 3/3 positive, p = 0.250 |
| rmse | +0.223, +0.231, +0.233 | +0.229 | 0.006 | 3/3 positive, p = 0.250 |
| psnr | +0.403, +0.384, +0.404 | +0.397 | 0.011 | 3/3 positive, p = 0.250 |
| ssim | +0.011, +0.011, +0.010 | +0.011 | 0.001 | 3/3 positive, p = 0.250 |

## Verdict against the pre-registered acceptance rules

**H1-INSAT** (fine-tuned model beats Farneback on MAE *and* RMSE, interval excluding zero, in at least 2 of 3 seeds): **3 of 3 seeds pass** -- ACCEPTED

**H2-INSAT** (all three per-seed PSNR deltas positive, mean > +0.2 dB): all positive = True, mean = +0.397 dB -- ACCEPTED

Intervals are percentile block bootstrap over whole test days (10 days per seed). At this block count these are indicative spreads, not calibrated 95% intervals, and 'excludes zero' is not a p-value. Each seed holds its own day-quota split, so per-seed numbers are not comparable to each other -- only the sign and the cross-seed aggregate are meaningful.

