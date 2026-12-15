# Predictability check: the oracle gain is real, the predicted gain is ~1/10 of it

Addendum to `g2-result.md`. This closes the gap that mattered more than P4: G2
measured an oracle, fitting the curvature to 1-minute frames inside the gap that no
model ever sees. Here the coefficient is estimated only from the two outer intervals
a four-frame model is given.

Data extended to 240 frames, 1-minute cadence, 2025-06-15 20:00-23:59 UTC, same M1
sector. Cold fraction below 235 K grows 8.4% to 24.8% across the four hours.

## The architectural comparison

Curvature applied on top of the occlusion mask, which is what the model would do. The
global scale is fitted to minimise the mask residual, so no gain here can be negative
by construction.

| gap | stratum | mask | +oracle | +predicted | oracle gain | **predicted gain** | 95% CI |
|---|---|---|---|---|---|---|---|
| 20 | convective | 0.759 K | 0.559 K | 0.740 K | 26.4% | **2.6%** | [2.2, 2.9] |
| 20 | convective, rho>=1 | 1.144 K | 0.488 K | 1.074 K | 57.3% | **6.2%** | [5.2, 7.2] |
| 30 | convective | 1.233 K | 0.844 K | 1.216 K | 31.6% | **1.4%** | [1.1, 1.8] |
| 30 | convective, rho>=1 | 1.833 K | 0.672 K | 1.778 K | 63.3% | **3.0%** | [2.1, 4.0] |

Intervals are block bootstraps over (time window x 30 px tile) blocks, 340-534 blocks
per row, never single pixels.

The predicted gain is **4-11% of the oracle gain**. It is statistically clear of zero
and practically negligible.

## Why, precisely

`corr(c_predicted, c_oracle)` is **0.33** at a 20-minute gap and **0.29** at 30.
Observed gain tracks `r^2` times the oracle gain almost exactly: `0.33^2 x 57.3% =
6.2%`, against 6.2% measured. The bottleneck is not the scaling, the loss, or the
blend. It is that the change in brightness rate across the two outer intervals
carries only about a tenth of the variance of the curvature inside the gap.

## P3, restated against the right baseline

The earlier "89-145% of model error" compared headroom to the chord, which flatters
it. Against the mask, and using the current model's approximate 1.85 K RMSE:

- oracle improvement, convective: 0.200 K, about **11%** of model error
- oracle improvement, rho>=1: 0.656 K, about **35%** of model error
- **predicted improvement, convective: 0.019 K, about 1% of model error**

A one percent effect will not surface in an ablation against training noise.

## Independent events

One sector, one day, four hours, one convective system. The 30-36 windows per gap
overlap heavily at a 5-minute stride, so the effective count is a handful of
independent time blocks, not 36. This is a case study and is reported as one.

## What this does and does not rule out

It does not rule out N1. It rules out **this estimator of Sdot**: a fixed pointwise
function of two outer-interval rates. A trained network sees whole frames and could
use spatial structure, cloud-top morphology and scene context that a two-number
pointwise estimator cannot. The 0.33 correlation bounds pointwise estimators of that
form, not learned ones.

But it does establish that the curvature is not simply readable from the neighbouring
rates, which was the assumption the four-frame input was meant to justify. Any
architecture that predicts `Sdot` from local rate differences inherits this ceiling.

The oracle gain remains large and real: 57-63% over the mask on the `rho>=1` stratum.
The value is there. Reaching it needs a better estimator, not a better blend.
