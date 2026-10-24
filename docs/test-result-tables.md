# Test-split result

Seeds with both arms scored: [7, 1337, 2024]. Seeds partially scored: none.

## H1 — model vs Farneback, on the frozen test split

| seed | arm | triplets | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|---|
| 7 | classical | 160 of 450 | 8 | +0.007 [-0.144, +0.071] | -0.049 [-0.321, +0.104] | +0.564 [+0.325, +0.690] | +0.0056 [+0.0045, +0.0063] |
| 7 | raft | 160 of 450 | 8 | -0.136 [-0.281, -0.068] | -0.339 [-0.584, -0.192] | -1.090 [-1.366, -0.916] | -0.0067 [-0.0103, -0.0044] |
| 1337 | classical | 160 of 468 | 8 | +0.081 [+0.066, +0.095] | +0.111 [+0.099, +0.121] | +0.599 [+0.513, +0.662] | +0.0063 [+0.0051, +0.0074] |
| 1337 | raft | 160 of 468 | 8 | -0.038 [-0.048, -0.027] | -0.114 [-0.144, -0.082] | -0.568 [-0.715, -0.405] | -0.0051 [-0.0074, -0.0031] |
| 2024 | classical | 160 of 374 | 8 | -0.060 [-0.252, +0.089] | -0.181 [-0.580, +0.121] | +0.295 [-0.070, +0.594] | +0.0053 [+0.0037, +0.0072] |
| 2024 | raft | 160 of 374 | 8 | -0.183 [-0.390, -0.023] | -0.398 [-0.827, -0.062] | -0.599 [-0.902, -0.290] | -0.0037 [-0.0047, -0.0024] |

## H2 — classical vs learned RAFT-lite flow, paired within each seed

| seed | n | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|
| 7 | 160 | 8 | +0.144 [+0.122, +0.179] | +0.290 [+0.237, +0.377] | +1.654 [+1.404, +1.912] | +0.0123 [+0.0101, +0.0157] |
| 1337 | 160 | 8 | +0.118 [+0.095, +0.141] | +0.225 [+0.185, +0.260] | +1.167 [+0.948, +1.343] | +0.0114 [+0.0082, +0.0147] |
| 2024 | 160 | 8 | +0.123 [+0.101, +0.142] | +0.218 [+0.175, +0.253] | +0.895 [+0.775, +1.064] | +0.0090 [+0.0076, +0.0111] |

### Across seeds

| metric | per-seed deltas | mean | sd | sign test |
|---|---|---|---|---|
| mae | +0.144, +0.118, +0.123 | +0.128 | 0.013 | 3/3 positive, p = 0.250 |
| rmse | +0.290, +0.225, +0.218 | +0.244 | 0.040 | 3/3 positive, p = 0.250 |
| psnr | +1.654, +1.167, +0.895 | +1.238 | 0.385 | 3/3 positive, p = 0.250 |
| ssim | +0.012, +0.011, +0.009 | +0.011 | 0.002 | 3/3 positive, p = 0.250 |

n = 3 seeds. The sign test is reported instead of a t-test p-value because at this n the t-test's strength comes from an assumption of normality that the data cannot support.

## H3 — per-week direction on MAE

| comparison | seed | weeks won | weeks total |
|---|---|---|---|
| classical model vs Farneback | 7 | 7 | 8 |
| raft model vs Farneback | 7 | 0 | 8 |
| classical model vs Farneback | 1337 | 8 | 8 |
| raft model vs Farneback | 1337 | 0 | 8 |
| classical model vs Farneback | 2024 | 7 | 8 |
| raft model vs Farneback | 2024 | 0 | 8 |
| classical vs raft | 7 | 8 | 8 |
| classical vs raft | 1337 | 8 | 8 |
| classical vs raft | 2024 | 8 | 8 |

## Verdict against the pre-registered acceptance rules

**H1** (classical model beats Farneback on MAE *and* RMSE, interval excluding zero, in at least 2 of 3 seeds): **1 of 3 seeds pass** — REJECTED

**H2** (all three per-seed PSNR deltas positive and mean > +0.3 dB): all positive = True, mean = +1.238 dB — ACCEPTED

Intervals are percentile block bootstrap over whole ISO weeks. With 8 or fewer weeks these are indicative spreads, not calibrated 95% intervals, and 'excludes zero' is not a p-value.

