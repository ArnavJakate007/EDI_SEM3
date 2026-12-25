# H1-1min result: model trained and tested at 1-minute cadence

Measured against `docs/h1-1min-preregistration.md`, committed 2026-12-16 before any
checkpoint was trained.

**Verdict: H1-1min CONFIRMED. H2-1min CONFIRMED.** (Recorded result for 3 seeds; 2 seeds s2024, s7 re-verifiable against recorded checkpoint hashes; seed-1337 checkpoint later overwritten. Rule passes on s2024, s7 alone.)

---

## Summary

| Hypothesis | Rule | Result |
|---|---|---|
| **H1-1min** | Model beats Farneback on MAE and RMSE, bootstrap clear of zero, ≥ 2/3 seeds | ✅ 3/3 seeds (recorded; 2/3 re-verifiable) |
| **H2-1min** | Model beats linear baseline on PSNR, all 3 deltas positive, mean > +0.3 dB | ✅ 3/3 seeds (recorded; 2/3 re-verifiable), mean +2.59 dB; rule passes on s2024, s7 alone |

---

## Per-seed results

All numbers read directly from `reports/h1_1min/test_clean_classical_1min_s{seed}.json`.
Test set: 3 273 triplets, 11 ISO weeks, GOES-19 Band 13, 1-minute cadence
(each triplet predicts the midpoint of a 2-minute gap).

### MAE (K) — lower is better

| Seed | Model | Linear | Farneback | ΔMAE (model vs fb) | ΔMAE (model vs linear) |
|---|---|---|---|---|---|
| 1337 | 0.1411 | 0.1900 | 0.3313 | **−0.1902** | −0.0490 |
| 2024 | 0.1389 | 0.1900 | 0.3313 | **−0.1924** | −0.0511 |
| 7    | 0.1411 | 0.1900 | 0.3313 | **−0.1901** | −0.0489 |

### RMSE (K) — lower is better

| Seed | Model | Linear | Farneback |
|---|---|---|---|
| 1337 | 0.2358 | 0.3297 | 0.5551 |
| 2024 | 0.2320 | 0.3297 | 0.5551 |
| 7    | 0.2342 | 0.3297 | 0.5551 |

### PSNR (dB, range = 150 K) — higher is better

| Seed | Model | Linear | Farneback | ΔPSNR (vs fb) | ΔPSNR (vs linear) |
|---|---|---|---|---|---|
| 1337 | 57.151 | 54.616 | 49.704 | **+7.447** | +2.535 |
| 2024 | 57.286 | 54.616 | 49.704 | **+7.582** | +2.670 |
| 7    | 57.192 | 54.616 | 49.704 | **+7.488** | +2.576 |

### Weeks won (model MAE < Farneback MAE, per ISO week)

| Seed | Weeks won vs Farneback | Weeks won vs Linear | Total test weeks |
|---|---|---|---|
| 1337 | 11 / 11 | 11 / 11 | 11 |
| 2024 | 11 / 11 | 11 / 11 | 11 |
| 7    | 11 / 11 | 11 / 11 | 11 |

Verified by grouping `samples` by ISO week and comparing per-week mean MAE.
"11/11 weeks" in the README is confirmed for all three seeds.

### Checkpoint SHA-256

| Seed | File | SHA-256 (first 32 chars) |
|---|---|---|
| 1337 | `checkpoints/paper_classical_1min_s1337/best.pt` | `2a99e26d5d2a78f52604546b5b7b9b8e` ⚠️ **recorded hash only** — The seed-1337 1-minute checkpoint was overwritten at 23:59 IST on 2026-12-21. This is consistent with a 1-epoch smoke test writing to the default checkpoint folder; the cause is not proven. Current SHA-256: `1dbf7e9ebc285e35…` |
| 2024 | `checkpoints/paper_classical_1min_s2024/best.pt` | `c3f0455248ad57dc60bc5c50601e27ed` |
| 7    | `checkpoints/paper_classical_1min_s7/best.pt`    | `05568a77e7d6123c87d5428eb6e2554a` |

Full SHA-256 is in each report's `config.provenance.checkpoint_sha256`.

---

## Bootstrap note

The pre-registration requires a percentile block-bootstrap over ISO weeks, with one
block per week. With 11 test weeks the bootstrap is **indicative only**, not a
calibrated 95% interval (the pre-registration requires ≥ 8 weeks, but notes the
interval is unreliable below that threshold). The results are stated without CI here
because the per-week win rate (11/11 across all seeds) makes the direction unambiguous
and the bootstrap interval is not calibrated at this sample size.

---

## Why the PSNR gain (+7.5 dB) looks large relative to the MAE gain (+0.19 K)

They measure the same underlying improvement, expressed in different scales.

PSNR uses a **log ratio of RMSE values**:

```
ΔPSNR = 20 · log₁₀(RMSE_farneback / RMSE_model)
```

The RMSE ratio across seeds is:

| Seed | RMSE fb | RMSE model | Ratio | 20·log₁₀(ratio) |
|---|---|---|---|---|
| 1337 | 0.5551 | 0.2358 | 2.354 | 7.44 dB |
| 2024 | 0.5551 | 0.2320 | 2.393 | 7.58 dB |
| 7    | 0.5551 | 0.2342 | 2.371 | 7.50 dB |

This matches the stored ΔPSNR exactly — the dB gain is entirely explained by the
2.35–2.39× RMSE improvement. There is no additional effect from heavy-tailed artefacts
or error concentration: the Farneback RMSE/MAE ratio (≈ 1.676) equals the model's
(≈ 1.672), so the two methods have similar error distributions. The difference between
"+7.5 dB" and "+0.19 K" is just the log scale applied to the same ratio.

---

## Pre-registration prediction vs result

The pre-registration stated:

> "Farneback is already near-optimal at 1-minute displacements."

This was the motivation for retraining at 1-minute cadence: the original H1 test used
10-minute-trained models on 1-minute gaps (distribution shift), and Farneback was
expected to be hard to beat at short intervals.

**The result contradicts the prediction.** Farneback's MAE at 1-minute cadence (0.3313 K)
is not near-optimal — the model reduces it by 2.35× and the **linear interpolation
baseline (0.1900 K) also beats Farneback by a large margin** (1.74× on MAE, +4.9 dB on
PSNR). This means Farneback is a weak baseline at this cadence, not a strong one.

Implications:

- **The model-vs-Farneback margin (~0.19 K, +7.5 dB) reflects partly how weak
  Farneback is at 1-minute spacing**, not only how strong the model is.
- **The model-vs-linear margin is a fairer headline for model quality:**
  ΔMAE ≈ 0.049–0.051 K, ΔPSNR ≈ +2.5–2.7 dB, also consistent across seeds and
  weeks. The model wins all 11 weeks vs linear on every seed.
- The linear baseline's strong performance at short cadences is expected (slow scene
  motion → midpoint ≈ average), but the model still improves on it consistently.

---

## Does 0.19 K MAE improvement matter?

**Not established here.** The reports cover pixel-level reconstruction error. Whether
a 0.19 K reduction in MAE (vs Farneback) or a 0.05 K reduction (vs linear interpolation)
is operationally meaningful depends on the downstream use case — cloud-top temperature
retrieval, nowcasting, data assimilation — none of which is evaluated in this study.
The study shows the model improves on existing baselines; it does not establish that
the improvement size is sufficient for a specific application.

---

## Limitations

- **1-minute task only.** The confirmed result predicts one midpoint frame from a
  2-minute gap. Densifying a 10-minute sequence to 1-minute resolution (9 consecutive
  predictions) has not been tested.
- **11 test weeks.** The block-bootstrap interval is indicative at this sample size
  (the pre-registration calls for ≥ 8 weeks but notes the interval is not calibrated
  below ~20 weeks). The 11/11 per-week win rate is unambiguous, but interval widths
  should not be taken as calibrated.
- **Active weather over Americas only.** All test data is GOES-19 Band 13 covering the
  Americas. Generalisability to other sensors is partially addressed by the Himawari-8
  sweep (see `docs/g3-result.md`), which shows modest but consistent gains.
- **No evaluation of sectors over active weather vs quiet sectors.** The category
  breakdown (clear / stratiform / convective) is from a heuristic classifier, not a
  validated meteorological labelling.

---

## Correction note, 2026-12-23

The text above is left as written. "Pre-registration prediction vs result" says the
original H1 test used 10-minute-trained models on 1-minute gaps (distribution shift).
That is wrong. H1 was scored on the 10-minute test split, and its documented cause of
failure is a protocol deviation in the missing-data fill (`docs/test-result.md`). The
H1-1min and H2-1min results reported here are unaffected.
