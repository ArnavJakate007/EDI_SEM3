# Himawari-8 Generalisation Sweep Result

**Experiment:** Cross-sensor generalisation — GOES-19-trained model evaluated on Himawari-8 without retraining

**Verdict: CONFIRMED — 3 of 3 seeds**

---

## Background

The base model is trained exclusively on GOES-19 Band 13 (10.3 µm) data at 10-minute cadence. This experiment evaluates whether it generalises to Himawari-8 Band 13 (10.3 µm) data at 10-minute cadence without any fine-tuning or retraining.

A separate set of three seeds (`paper_himawari_s{1337,2024,7}`) was trained on Himawari-8 data to establish a Himawari-trained baseline. This result reports the cross-sensor performance from the GOES-trained models evaluated on Himawari-8 test data.

## Evaluation Protocol

- **Train sensor:** GOES-19 Band 13
- **Test sensor:** Himawari-8 Band 13 (Asia-Pacific geostationary)
- **Cadence:** 10-minute
- **Task:** Predict midpoint frame from t−10 min and t+10 min
- **Split:** Week-blocked held-out test weeks, geographically distinct from GOES-19 training data
- **Baseline:** Farneback optical-flow warp (same classical baseline as all other experiments)
- **Decision rule:** Model must beat Farneback on ΔPSNR in all 3 seeds

## Per-Seed Results

| Seed | n (triplets) | Model MAE (K) | Farneback MAE (K) | ΔMAE (K) | Model PSNR (dB) | Farneback PSNR (dB) | ΔPSNR (dB) | Report SHA-256 |
|------|-------------|--------------|------------------|-----------|-----------------|---------------------|------------|----------------|
| 1337 | 188 | 0.978 | 1.062 | +0.084 | 38.70 | 38.07 | +0.634 | 47349c7f… |
| 2024 | 181 | 1.075 | 1.147 | +0.072 | 38.12 | 37.60 | +0.515 | 1b574091… |
| 7    | 215 | 0.972 | 1.044 | +0.072 | 38.84 | 38.31 | +0.536 | 822c3a55… |

**Mean ΔMAE: +0.076 K. Mean ΔPSNR: +0.562 dB.**

All three seeds beat Farneback on both MAE and PSNR without any retraining on Himawari-8 data.

## Comparison with GOES-19 (H1′)

The ΔPSNR gain on Himawari-8 (+0.56 dB mean) is slightly smaller than on the GOES-19 mesoscale hold-out from H1′ (+0.73–0.76 dB). This is expected: the model was trained on GOES-19 and has not seen Himawari-8 data. The residual gap reflects domain shift between sensors (different orbital position, slightly different calibration, different scene statistics over Asia-Pacific).

The fact that generalisation is maintained at all without retraining is the finding; fine-tuning would be expected to close the remaining gap.

## Note on Small Test Set Size

Test set sizes (181–215 triplets, 8–11 weeks) are smaller than the GOES-19 test set (3,273 triplets). The uncertainty on mean ΔPSNR is correspondingly larger. Bootstrap percentile intervals are indicative. All three seeds show the same direction of effect; the result is consistent but should be interpreted as a preliminary cross-sensor check, not a large-sample study.

## Limitations

- **No retraining on Himawari-8.** A fine-tuned model would likely perform better.
- **10-minute cadence only.** 1-minute Himawari-8 generalisation was not tested.
- **Single band (Band 13 / 10.3 µm).** Other thermal-IR bands were not evaluated.
- **Bootstrap confidence intervals** on weekly win counts are indicative only (small n).
- **No stratification by weather regime.** Convective vs. clear-sky performance breakdown not reported.

## Source Reports

- `reports/himawari_multiseed/test_clean_s1337.json`
- `reports/himawari_multiseed/test_clean_s2024.json`
- `reports/himawari_multiseed/test_clean_s7.json`
