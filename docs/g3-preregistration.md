# G3 pre-registration: can growth acceleration be predicted at all?

Written before any additional data was fetched. Follows `g2-predictability.md`, which
found the oracle curvature worth 57-63% of the leftover error on fast-evolving
convection, but recoverable only to 4-11% of that by a pointwise estimator built from
two outer-interval rates (`r = 0.33`).

G3 asks whether any estimator reaches it, on enough separate events to mean something.

## Why the previous number could not settle it

One storm, one day, four hours. A CNN trained there can memorise that storm, so any
correlation it reaches is uninterpretable. Days are the unit of independence, not
windows: neighbouring windows in one sequence share the same cloud field.

## Data

- **Training:** at least 10 separate convective days.
- **Held-out test:** at least 3 further convective days, never seen in fitting or
  model selection.
- **Quiet days:** days with no pixel below 235 K in the sector and no lightning, for
  the P4 control that `g2-result.md` left outstanding.
- Splits are **by day**. No day contributes to both fitting and evaluation.
- GOES-19 `ABI-L1b-RadM`, channel C13, 1-minute cadence, regridded per file at
  0.04 deg.

## The noise ceiling comes first

`c_oracle` is itself fitted per pixel from a handful of interior 1-minute samples, so
it carries noise. No estimator can correlate with it beyond what that noise permits,
and comparing against 1.0 would reject a good estimator for the wrong reason.

Ceiling estimate: fit `c_oracle` separately on odd and even interior minutes and
correlate the two fits. With `r_split` between the halves, the attainable ceiling is
approximately `sqrt(r_split)`.

**Every threshold below is a fraction of that ceiling, not of 1.0.**

## Two estimators, evaluated the same way

**Physics.** A growing cloud top cools quickly, then slows as it nears the tropopause,
which acts as a temperature floor. Relaxation toward that floor,
`dT/dt = -k (T - T_trop)`, implies `Sdot ~= -k S0`: the curvature follows from the
current cooling rate and the top's distance from the floor. `T_trop` is taken as the
coldest brightness temperature in the scene. One or two constants are fitted on the
training days only.

**Learned.** A small CNN over the four input frames, predicting `c_oracle`. Trained on
the training days, selected on a validation split of those same days, evaluated once
on the held-out days.

## Decision rule, fixed now

Scored on held-out days, as a fraction of the noise ceiling:

| Held-out result | Decision |
|---|---|
| Physics estimator reaches **>= 0.6** | Build N1 around it. Strongest available claim: the estimator is physically explainable, which partly restores the reading G2 undercut. |
| Only the CNN reaches **>= 0.6** | Build N1 with a learned `Sdot` head. Accuracy claim only; physics stays with N4. |
| Neither reaches **0.4** | Lead with N4/N5. Publish the negative result. |

The last row is a result, not a failure: "curvature explains 57-63% of the leftover
error on fast-evolving convection but cannot be recovered from neighbouring frames"
tells the field where the limit sits, and fits a letter.

## What a success would actually be worth

Carried through, so the paper is not oversold later. At `r = 0.7` of a perfect target:

- `rho>=1` stratum: gain ~ `0.49 x 0.656 K ~= 0.32 K`, about **17%** of the model's
  1.85 K error. Visible.
- all convective pixels: gain ~ `0.49 x 0.200 K ~= 0.10 K`, about **5%**. Marginal.

Whole-image PSNR will barely move even if N1 works entirely. The paper must therefore
lead with stratified results on rapidly evolving convection, with those metrics in the
main table rather than in supplementary material. If the headline is whole-image PSNR,
this work will look like a null result whether or not it is one.

## Scope flag

Most of the model's 1.85 K error lies outside N1's reach and is most likely motion
error. N1 addresses one slice. The flow and loss upgrades (blueprint ablation rows
2-4) plausibly account for a larger share of whole-image gains and should proceed in
parallel rather than behind this gate.

## Order

1. Fetch: candidate days scanned cheaply, then full sequences for selected days,
   quiet days included in the same pass.
2. Noise ceiling by split-half.
3. Physics estimator.
4. CNN.

All evaluated on held-out days against the rule above.
