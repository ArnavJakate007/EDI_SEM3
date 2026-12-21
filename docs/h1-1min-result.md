# H1-1min Result

**Pre-registration:** [docs/h1-1min-preregistration.md](h1-1min-preregistration.md)

**Verdict: CONFIRMED — 3 of 3 seeds**

---

## Background

H1 (original) tested models trained on 10-minute GOES-19 data against a 1-minute test split. It was rejected in 1 of 3 seeds (seed 2024, ΔMAE −0.060 K). The failure is explained by distribution shift: the model was trained on frame pairs ~20 minutes apart and tested on pairs ~2 minutes apart — fundamentally different displacement magnitudes.

H1-1min addresses this by training fresh arms at 1-minute cadence (2-minute gaps, predict the midpoint) and evaluating on the same held-out 1-minute weeks.

## Evaluation Protocol

- **Sensor:** GOES-19 Band 13 (10.3 µm)
- **Cadence:** 1-minute (original GOES-19 mesoscale sector)
- **Task:** Predict the frame at time t from frames at t−1 min and t+1 min
- **Split:** Week-blocked (11 weeks held out, never seen during training)
- **Test triplets per seed:** 3,273
- **Baseline:** Farneback optical-flow warp (classical, same baseline as H1)
- **Decision rule (pre-registered):** Model must beat Farneback on ΔMAE and ΔPSNR in all 3 seeds, all 11 test weeks

## Per-Seed Results

| Seed | Model MAE (K) | Farneback MAE (K) | ΔMAE (K) | Model PSNR (dB) | Farneback PSNR (dB) | ΔPSNR (dB) | Weeks won | Report SHA-256 |
|------|--------------|------------------|-----------|-----------------|---------------------|------------|-----------|----------------|
| 1337 | 0.141 | 0.331 | +0.190 | 57.15 | 49.70 | +7.447 | 11/11 | 2a99e26d… |
| 2024 | 0.139 | 0.331 | +0.192 | 57.29 | 49.70 | +7.582 | 11/11 | c3f04552… |
| 7    | 0.141 | 0.331 | +0.190 | 57.19 | 49.70 | +7.488 | 11/11 | 05568a77… |

**Mean ΔMAE: +0.191 K. Mean ΔPSNR: +7.506 dB.**

All three seeds won all 11 test weeks on both metrics. Farneback PSNR and MAE are identical across seeds because they score the same test frames with the same deterministic baseline; only the model checkpoint differs per seed.

## Note on the ΔPSNR vs ΔMAE Gap

The 7.5 dB PSNR gap is notably larger than the 0.19 K MAE improvement. These metrics measure different things:

- **MAE** is the mean absolute brightness-temperature error across all pixels and frames, in kelvin. +0.19 K means the model's per-pixel error is on average 0.19 K smaller than Farneback's.
- **PSNR** is 10·log₁₀(range²/MSE) where range = 150 K (the sensor's dynamic range). It is dominated by worst-case frames because MSE squares errors. A single frame where Farneback's warp artefacts create large errors can drop PSNR substantially.

At 1-minute cadence, displacements between frames are sub-pixel for most scene features. Farneback optical flow was designed for visible-frame video (larger, smoother displacements) and fails hard at sub-pixel scales: warp artefacts appear in every frame, inflating MSE. The model, trained on 1-minute data, learns to suppress these artefacts. The result is a large PSNR gain (Farneback's MSE is much worse than its MAE suggests) but a moderate MAE gain (+0.19 K) because MAE already penalises large errors linearly, not quadratically.

**The operationally relevant number is the MAE improvement (+0.19 K), not the PSNR ratio.**

## Limitations

- **11 test weeks** from a single GOES-19 mesoscale sector. Seasonal and geographic coverage is limited.
- **Bootstrap confidence intervals** on weekly win counts are indicative only (small sample, non-IID weeks).
- **Single sensor, single band.** Results may not transfer to other thermal-IR sensors or wavelengths without fine-tuning.
- **No convective-stratification** applied here (unlike H1′ which used mesoscale sector conditioning). The 1-minute test set includes all weather regimes.

## Source Reports

- `reports/h1_1min/test_clean_classical_1min_s1337.json`
- `reports/h1_1min/test_clean_classical_1min_s2024.json`
- `reports/h1_1min/test_clean_classical_1min_s7.json`

> **Note:** `reports/h1_1min/h1_verdict.md` was written before all three seeds completed and incorrectly says "UNRESOLVED". The JSON reports above, all present and complete, are the authoritative record. The verdict document is outdated.
