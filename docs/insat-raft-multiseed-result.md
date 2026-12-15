# INSAT RAFT-lite multi-seed replication result

Seeds fully scored: [7, 1337, 2024]. Missing: none.

## H2-INSAT-RAFT — classical vs RAFT-lite, paired within each seed

| seed | n | days | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|
| 7 | 403 | 10 | +0.054 [+0.045, +0.062] | +0.108 [+0.091, +0.127] | +0.221 [+0.172, +0.275] | +0.0065 [+0.0056, +0.0075] |
| 1337 | 378 | 10 | +0.030 [+0.019, +0.041] | +0.056 [+0.036, +0.075] | +0.107 [+0.065, +0.151] | +0.0057 [+0.0044, +0.0070] |
| 2024 | 386 | 10 | +0.036 [+0.015, +0.068] | +0.081 [+0.025, +0.157] | +0.137 [+0.048, +0.280] | +0.0027 [+0.0013, +0.0050] |

### Across seeds

| metric | per-seed deltas | mean | sd | sign test |
|---|---|---|---|---|
| mae | +0.054, +0.030, +0.036 | +0.040 | 0.012 | 3/3 positive, p = 0.250 |
| rmse | +0.108, +0.056, +0.081 | +0.081 | 0.026 | 3/3 positive, p = 0.250 |
| psnr | +0.221, +0.107, +0.137 | +0.155 | 0.059 | 3/3 positive, p = 0.250 |
| ssim | +0.007, +0.006, +0.003 | +0.005 | 0.002 | 3/3 positive, p = 0.250 |

## Verdict against the pre-registered acceptance rule

**H2-INSAT-RAFT** (classical beats RAFT-lite: all three per-seed PSNR deltas positive, mean > +0.07 dB): all positive = True, mean = +0.155 dB -- ACCEPTED

Intervals are percentile block bootstrap over whole test days (10 days per seed). At this block count these are indicative spreads, not calibrated 95% intervals. Each seed holds its own day-quota split, so per-seed numbers are not comparable to each other -- only the sign and the cross-seed aggregate are meaningful. The classical arm's checkpoints and Farneback samples are frozen, reused from `reports/insat_multiseed/`, not recomputed here.

