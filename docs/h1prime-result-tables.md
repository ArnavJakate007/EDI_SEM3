# Test-split result

Seeds with both arms scored: [7, 1337, 2024]. Seeds partially scored: none.

## H1 — model vs Farneback, on the frozen test split

| seed | arm | triplets | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|---|
| 7 | classical | 356 of 356 | 10 | +0.079 [+0.049, +0.107] | +0.122 [+0.081, +0.164] | +0.760 [+0.433, +1.209] | +0.0064 [+0.0042, +0.0083] |
| 7 | raft | 356 of 356 | 10 | -0.086 [-0.134, -0.053] | -0.129 [-0.226, -0.060] | -0.560 [-0.869, -0.262] | -0.0075 [-0.0129, -0.0038] |
| 1337 | classical | 356 of 356 | 10 | +0.075 [+0.044, +0.104] | +0.117 [+0.076, +0.159] | +0.727 [+0.397, +1.182] | +0.0061 [+0.0039, +0.0081] |
| 1337 | raft | 356 of 356 | 10 | -0.029 [-0.067, -0.001] | -0.057 [-0.121, -0.014] | -0.235 [-0.467, -0.033] | -0.0034 [-0.0076, -0.0009] |
| 2024 | classical | 356 of 356 | 10 | +0.076 [+0.046, +0.105] | +0.122 [+0.081, +0.163] | +0.753 [+0.426, +1.201] | +0.0062 [+0.0041, +0.0082] |
| 2024 | raft | 356 of 356 | 10 | -0.024 [-0.052, +0.000] | -0.029 [-0.080, +0.021] | -0.105 [-0.420, +0.273] | -0.0020 [-0.0049, +0.0002] |

## H2 — classical vs learned RAFT-lite flow, paired within each seed

| seed | n | weeks | MAE (K) | RMSE (K) | PSNR (dB) | SSIM |
|---|---|---|---|---|---|---|
| 7 | 356 | 10 | +0.165 [+0.117, +0.223] | +0.251 [+0.176, +0.355] | +1.320 [+1.018, +1.648] | +0.0139 [+0.0091, +0.0198] |
| 1337 | 356 | 10 | +0.104 [+0.069, +0.147] | +0.174 [+0.119, +0.245] | +0.962 [+0.663, +1.309] | +0.0096 [+0.0059, +0.0142] |
| 2024 | 356 | 10 | +0.101 [+0.076, +0.131] | +0.150 [+0.113, +0.200] | +0.858 [+0.671, +1.024] | +0.0083 [+0.0058, +0.0113] |

### Across seeds

| metric | per-seed deltas | mean | sd | sign test |
|---|---|---|---|---|
| mae | +0.165, +0.104, +0.101 | +0.123 | 0.036 | 3/3 positive, p = 0.250 |
| rmse | +0.251, +0.174, +0.150 | +0.192 | 0.053 | 3/3 positive, p = 0.250 |
| psnr | +1.320, +0.962, +0.858 | +1.047 | 0.242 | 3/3 positive, p = 0.250 |
| ssim | +0.014, +0.010, +0.008 | +0.011 | 0.003 | 3/3 positive, p = 0.250 |

n = 3 seeds. The sign test is reported instead of a t-test p-value because at this n the t-test's strength comes from an assumption of normality that the data cannot support.

## H3 — per-week direction on MAE

| comparison | seed | weeks won | weeks total |
|---|---|---|---|
| classical model vs Farneback | 7 | 9 | 10 |
| raft model vs Farneback | 7 | 0 | 10 |
| classical model vs Farneback | 1337 | 9 | 10 |
| raft model vs Farneback | 1337 | 4 | 10 |
| classical model vs Farneback | 2024 | 9 | 10 |
| raft model vs Farneback | 2024 | 4 | 10 |
| classical vs raft | 7 | 10 | 10 |
| classical vs raft | 1337 | 10 | 10 |
| classical vs raft | 2024 | 10 | 10 |

## Verdict against the pre-registered acceptance rules

**H1** (classical model beats Farneback on MAE *and* RMSE, interval excluding zero, in at least 2 of 3 seeds): **3 of 3 seeds pass** — ACCEPTED

**H2** (all three per-seed PSNR deltas positive and mean > +0.3 dB): all positive = True, mean = +1.047 dB — ACCEPTED

Intervals are percentile block bootstrap over whole ISO weeks. With 8 or fewer weeks these are indicative spreads, not calibrated 95% intervals, and 'excludes zero' is not a p-value.

