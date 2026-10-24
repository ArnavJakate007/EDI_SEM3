# B2 pre-registration: do interpolated frames improve a downstream forecast?

Written before any lightning data was fetched and before any downstream model was
built. Thresholds, metrics and the decision rule are fixed here, including the null
outcome, so a tie cannot be reframed afterwards as "inconclusive, needs more data".

## The question nobody has answered

The deep-research survey found **zero published work demonstrating that temporally
interpolated satellite frames improve a downstream forecasting model against a
real-frames-only control** -- not for satellites, not in any domain. The literature
splits cleanly into papers that *build* interpolators, scored with PSNR and SSIM, and
papers that *consume* real frames for nowcasting. Nobody has closed the loop.

The one quantified positive is Weather4cast'23 (arXiv:2311.18341), +0.0035 mCSI, and
its "interpolation" is linear mixup applied to inputs *and* targets -- a regulariser
for frame-noise robustness, not cadence enhancement. It cannot be cited as evidence
that synthetic frames add temporal information.

Apke et al. (JTECH 2025) own the nearest claim: temporal interpolation improving a
downstream *geophysical product*, 4.6-13.5% cloud-top-height RMSE reduction. What is
unclaimed is a **learned** interpolator, a **forecast-skill** task, and a with/without
control against **real high-cadence truth**.

## Design: three arms, one varying factor

Identical downstream model, identical truth, identical time window. Only the sampling
density of the input differs.

| arm | input frames | role |
|---|---|---|
| **A** control | real at 0, -20, -40 min | native cadence |
| **B** treatment | real at 0, -20, -40 plus **synthetic** at -10, -30 | what the interpolator offers |
| **C** ceiling | real at 0, -10, -20, -30, -40 min | what B approximates |

A and B and C span the same 40 minutes. The comparison is therefore **denser sampling
of one window**, not a longer history, which is the question an operational user
actually faces.

**C is what makes the result interpretable.** B > A alone says interpolation helps.
B near C says it recovers the available information; B near A says it does not. The
project's own DMW wind ladder -- 13.74 to 12.89 against a 10.64 floor -- recovered 27%
of the available gap, and that is the honest prior expectation here.

## Task and truth

Predict whether GLM lightning flashes occur within the next 30 minutes, in a 16x16 km
neighbourhood.

- **Truth: GLM-L2-LCFA**, 20-second granules on the free anonymous NOAA bucket,
  gridded to flash occurrence per neighbourhood per interval.
- **GLM is truth only and never an input, in any arm.** Validation against lightning
  is meaningless if lightning trained the model. Information flows ABI -> lightning in
  every operational system, and GLM onset lags the cooling that predicts it.
- Cooling-to-first-flash lead is documented at 30-45 minutes, so a 30-minute horizon
  sits inside the window where the signal exists.

## Data

The nine days of one-minute mesoscale C13 already fetched for G4 provide **all three
arms from one source**: subsample to 20 minutes for A, to 10 minutes for C, and
synthesise B's intermediate frames from A's. Same scenes, same pixels, same geometry.
Only GLM is newly fetched.

Nine days is unlikely to be enough -- lightning is rare and the class imbalance is
severe -- so days are added until the minimum event rate below is met. Splits are **by
day**, never by sample.

## Metrics, fixed now

- **Primary: max-pooled CSI** at a 30-minute lead, 16x16 km neighbourhood.
- **Secondary: POD, FAR and frequency bias.** FAR and frequency bias are reported
  alongside CSI and not buried, because the specific documented risk of higher cadence
  is *more false alarms*, and an aggregate CSI hides that.
- Paired bootstrap over held-out **days**, not samples: arms share the same days, so
  the comparison is paired and must be analysed as such. (An unpaired test on a paired
  design already produced a wrong verdict once in this project, reporting p = 0.419
  where the paired value was 0.036.)

## Validity conditions, checked before the result is read

The experiment is uninformative, and will be reported as such rather than as a null,
if any of these fails:

1. **Event rate.** At least 5% of evaluated neighbourhoods contain a flash in the
   target window. Below that, CSI is dominated by the imbalance.
2. **No saturation.** Arm C must beat a persistence baseline by a clear margin. If the
   downstream model cannot use temporal information at all, the arms cannot separate
   and the test measures nothing.
3. **No leakage.** No day appears in both training and evaluation, and no GLM-derived
   quantity enters any arm's input.

## Decision rule

All four outcomes are reportable. That is the point of fixing them now.

| outcome | reading |
|---|---|
| **B > A**, paired bootstrap 95% CI clear of zero | Interpolated frames improve downstream skill. Report the fraction of the A-to-C gap recovered. |
| **B ~ A** and **C > A** | The information exists in denser sampling but the interpolator does not recover it. A negative about this interpolator. |
| **B ~ A ~ C** | The task does not need temporal density. A negative about the task, not the interpolator -- consistent with MetNet finding two input frames sufficient. |
| **B < A** | Interpolation actively hurts, most plausibly through the derivative-oscillation mode Ribeiro et al. documented when 1-minute data produced more false alarms than 5-minute. |

**A tie is the headline, not a reason to keep searching.** "Interpolated frames do not
improve downstream forecast skill" would be the first such measurement in any domain
and answers the open question directly. Adding days until a positive appears is the
failure mode pre-registration exists to prevent.

## Recorded counter-evidence

Weighed before the result, as in G4 where the pre-registered counter-evidence proved
correct:

- **Ribeiro et al. 2019 (WAF 34):** 1-minute GOES gave more lead time but many false
  alarms from "oscillations in the satellite-derived parameters", and **5-minute beat
  both 1-minute and 10/15-minute** on skill with fewer false alarms. Cadence benefit
  is not monotonic.
- **MetNet:** two input frames were sufficient for equivalent CSI; a separate
  cloud-cover study found more than two input images gave no benefit.
- **Global MetNet**, the leading operational multi-source system, ingests geostationary
  imagery at 30-minute mosaics with about an hour of latency, and removing
  geostationary input entirely costs it only 0.03-0.05 CSI. The operational demand
  signal for sub-15-minute frames is weak.

Taken together these make a null result more likely than not. It is pre-registered as
publishable for exactly that reason.
