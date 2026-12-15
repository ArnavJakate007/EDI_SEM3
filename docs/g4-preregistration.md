# G4 pre-registration: does multi-spectral input recover what C13 cannot?

Written before any multi-channel data was fetched. Thresholds fixed here so they
cannot be tuned to the result, as in `g2-preregistration.md` and
`g3-preregistration.md`.

## The question G3 did not ask

G3 established that growth acceleration inside a 20-minute gap is **not recoverable
from four frames of single-channel 10.3 um imagery**: naive rate difference r = 0.372,
tropopause-relaxation physics r = 0.311, a small CNN r = 0.487, against a measured
split-half noise ceiling of 0.999 on 19 day-held-out days.

That is a statement about **one channel**, not about the observable. The convective
literature says the signal has not vanished at that lookback, it has moved:

- **Senf & Deneke (2017, JAMC 56, 1827-1845):** at a 30-minute lookback cooling rates
  sit a factor of 4 below their maximum while glaciation rates are only a factor of
  ~1.5 below. Their words: "the sensitivity to cloud growth is much lower than to
  glaciation for obtaining meaningful lead times."
- **Mecikalski et al. (2008, MWR 136(12)):** the 6.5-10.7 um difference is "more
  important than the 15-min trend in this field, as well as cloud-top cooling rates."
  Single-field POD for CI within 30 min: 13.3-10.7 um 88.3%, 6.5-10.7 um 75.1%,
  30-min 10.7 trend 73.0%.
- **No published work predicts cooling rate as a regression at all.** Every
  operational product is a classifier.

So the hypothesis is specific: the curvature is absent from the window channel's
history but present in the phase and water-vapour channels at the same lookback.

## Counter-evidence that must be weighed

**Henderson, Otkin & Mecikalski (MWR, GOES-16 ABI 5-min):** "Clouds with slower growth
rates display similar BT trends as clouds exhibiting growth, which suggests that
forecasting CI using geostationary satellites might require additional information
beyond those derived at cloud top." That is a statement about passive radiometry at
any wavelength -- no channel sees the in-cloud updraft that sets the growth rate. It
caps what any multi-spectral result can achieve.

**LightningCast**, the most capable modern multi-channel ABI CNN, uses **no
water-vapour band at all** (bands 2, 5, 13, 15). Its developers call additional
channels "under investigation", so this is untested rather than a negative, but it is
a real counter-signal.

## Data

GOES-19 `ABI-L1b-RadM`, 1-minute mesoscale, the same convective days G3 used, with
channels added in the order the literature ranks them:

| band | wavelength | why |
|---|---|---|
| C13 | 10.3 um | the baseline, already measured |
| C16 | 13.3 um | highest single-field CI POD (88.3%) |
| C08 | 6.2 um | water vapour; dominant in an independent overshooting-top model |
| C11 | 8.4 um | as the 8.4-10.3 glaciation difference |

C07 (3.9 um) is excluded: its solar-zenith dependence is non-stationary and
Mecikalski & Bedka could not set thresholds for it.

Days held out by day, exactly as in G3, so the comparison is against a number measured
the same way on the same scenes.

## Measurement

The G3 pipeline unchanged, with the input widened. The oracle target `c_oracle`, the
noise ceiling, the strata and the held-out days all stay as they were, so the only
thing that moves is what the estimator is allowed to see.

Reported for each channel set: held-out correlation with `c_oracle` on convective
pixels and on the `rho >= 1` stratum, and gain over the occlusion mask.

## Decision rule, fixed now

Scored on held-out days, as a fraction of the 0.999 noise ceiling:

| held-out r, convective | decision |
|---|---|
| **>= 0.70** | The physics claim is restored. Multi-spectral becomes the paper's core and the architecture takes extra channels. |
| **0.55 - 0.70** | Worth building but not a headline. Report as a measured improvement over single-channel, keep the paper led by calibration and validation. |
| **< 0.55** | Stop. Report "growth acceleration is not recoverable from geostationary radiometry at this lookback, single- or multi-channel" as a finding, and cite Henderson's cloud-top-information limit as the explanation. |

The literature-supported expectation is 0.55-0.70, from Senf & Deneke's factor-4
versus factor-1.5 decay and from the ~28% of variance that PC2 and PC3 add beyond PC1
in Mecikalski's field analysis. A result at or below 0.487 would mean the extra
channels carry nothing this estimator can use, which is itself worth reporting.

## What a success would be worth

Carried through honestly, as in G3. At r = 0.70 the recoverable share of the oracle
gain is roughly `0.70^2 = 49%`, so on the `rho >= 1` stratum the gain over the mask
would be about `0.49 x 0.656 K = 0.32 K`, around 17% of the model's error on that
stratum and far less domain-aggregate. Multi-spectral does not rescue whole-image
PSNR, and the paper must not imply it does.

## Scope note

The third row is not a failure. "Growth acceleration cannot be recovered from
geostationary radiometry at a 20-minute lookback, and here is the multi-channel
evidence" is a stronger negative result than the single-channel version, and it is
the one the field would cite.
