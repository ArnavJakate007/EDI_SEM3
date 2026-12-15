# Test-split result

Seeds with both arms scored: [7, 1337, 2024]. Seeds partially scored: none.

## H1 — model vs Farneback, on the frozen test split

| seed | arm | triplets | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|---|
| 7 | classical | 160 of 450 | 8 | +0.076 [+0.064, +0.084] | +0.117 [+0.099, +0.131] | +0.730 [+0.551, +0.899] | +0.0060 [+0.0049, +0.0067] |
| 7 | raft | 160 of 450 | 8 | -0.072 [-0.113, -0.047] | -0.178 [-0.278, -0.122] | -0.931 [-1.287, -0.720] | -0.0064 [-0.0100, -0.0040] |
| 1337 | classical | 160 of 468 | 8 | +0.081 [+0.066, +0.095] | +0.111 [+0.099, +0.121] | +0.599 [+0.513, +0.662] | +0.0063 [+0.0051, +0.0074] |
| 1337 | raft | 160 of 468 | 8 | -0.038 [-0.048, -0.027] | -0.114 [-0.144, -0.082] | -0.568 [-0.715, -0.405] | -0.0051 [-0.0074, -0.0031] |
| 2024 | classical | 160 of 374 | 8 | +0.073 [+0.061, +0.089] | +0.106 [+0.093, +0.121] | +0.523 [+0.463, +0.594] | +0.0059 [+0.0049, +0.0072] |
| 2024 | raft | 160 of 374 | 8 | -0.030 [-0.039, -0.021] | -0.065 [-0.106, -0.036] | -0.346 [-0.504, -0.241] | -0.0030 [-0.0041, -0.0023] |

## H2 — classical vs learned RAFT-lite flow, paired within each seed

| seed | n | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|
| 7 | 160 | 8 | +0.148 [+0.125, +0.185] | +0.296 [+0.245, +0.388] | +1.661 [+1.418, +1.916] | +0.0123 [+0.0102, +0.0157] |
| 1337 | 160 | 8 | +0.118 [+0.095, +0.141] | +0.225 [+0.185, +0.260] | +1.167 [+0.948, +1.343] | +0.0114 [+0.0082, +0.0147] |
| 2024 | 160 | 8 | +0.103 [+0.089, +0.123] | +0.171 [+0.132, +0.218] | +0.869 [+0.726, +1.063] | +0.0089 [+0.0075, +0.0111] |

### Across seeds

| metric | per-seed deltas | mean | sd | sign test |
|---|---|---|---|---|
| mae | +0.148, +0.118, +0.103 | +0.123 | 0.023 | 3/3 positive, p = 0.250 |
| rmse | +0.296, +0.225, +0.171 | +0.230 | 0.063 | 3/3 positive, p = 0.250 |
| psnr | +1.661, +1.167, +0.869 | +1.232 | 0.400 | 3/3 positive, p = 0.250 |
| ssim | +0.012, +0.011, +0.009 | +0.011 | 0.002 | 3/3 positive, p = 0.250 |

n = 3 seeds. The sign test is reported instead of a t-test p-value because at this n the t-test's strength comes from an assumption of normality that the data cannot support.

## H3 — per-week direction on MAE

| comparison | seed | weeks won | weeks total |
|---|---|---|---|
| classical model vs Farneback | 7 | 8 | 8 |
| raft model vs Farneback | 7 | 0 | 8 |
| classical model vs Farneback | 1337 | 8 | 8 |
| raft model vs Farneback | 1337 | 0 | 8 |
| classical model vs Farneback | 2024 | 8 | 8 |
| raft model vs Farneback | 2024 | 0 | 8 |
| classical vs raft | 7 | 8 | 8 |
| classical vs raft | 1337 | 8 | 8 |
| classical vs raft | 2024 | 8 | 8 |

## Verdict against the pre-registered acceptance rules

**H1** (classical model beats Farneback on MAE *and* RMSE, interval excluding zero, in at least 2 of 3 seeds): **3 of 3 seeds pass** — ACCEPTED

**H2** (all three per-seed PSNR deltas positive and mean > +0.3 dB): all positive = True, mean = +1.232 dB — ACCEPTED

Intervals are percentile block bootstrap over whole ISO weeks. With 8 or fewer weeks these are indicative spreads, not calibrated 95% intervals, and 'excludes zero' is not a p-value.

