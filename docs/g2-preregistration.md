# G2 pre-registration: does growth acceleration have realisable headroom?

Written before any data was fetched or examined. Committed ahead of the analysis so
the thresholds cannot be tuned to the result. If a threshold changes after this
commit, the change and its reason are recorded in a follow-up commit, and the gate
is reported as amended rather than passed.

## The question

The model under consideration writes cloud-top brightness along a motion path as a
source that varies linearly in time, `S(t) = S0 + t*Sdot`. Integrating and pinning
the endpoints gives

    T_t = (1-t)*W(I0) + t*W(I1) - 0.5*dt*Sdot*t*(1-t)

`S0` is fully determined by the endpoints and contributes nothing beyond the warped
linear blend. The whole physical contribution is the curvature term in `Sdot`.

G2 asks whether that term has headroom that the architecture can actually realise,
before any of it is built.

## Why a plain headroom number would mislead

A learned visibility blend of the Super SloMo form reproduces `t(1-t)` curvature
almost exactly whenever the endpoints differ appreciably. Measured over a sweep of
visibility ratios, it absorbs ~96% of the curvature at a 40 K endpoint gap, ~93% at
10 K, and only ~27% at 0.5 K, with cosine similarity to `t(1-t)` above 0.99.

So headroom that sits on monotonically evolving pixels is headroom the blend already
captures, and `Sdot` cannot claim it. The gate must therefore be decided on the
stratum where the curvature is *not* absorbable.

## Stratifier, defined before looking

For each pixel, along its path, with `T(t)` sampled from the 1-minute series:

    G = |T(1) - T(0)|                                  endpoint gap
    D = max_t | T(t) - ((1-t)*T(0) + t*T(1)) |         interior excursion
    rho = D / max(G, 0.1 K)

The **identifiable stratum** is `rho >= 1`: the interior departs from the endpoint
chord by at least as much as the endpoints differ. The 0.1 K floor keeps `rho`
finite where both are near zero; those pixels carry no signal either way.

## Measurements

1. **Headroom** — RMSE at the interval midpoint of the best achievable constant-rate
   blend along paths chained from consecutive 1-minute flows. Best achievable, not
   model output: this is an oracle bound.
2. **Capture** — the fraction of that midpoint RMSE removed by the best quadratic in
   time, which is exactly what `Sdot` can represent. Headroom the quadratic cannot
   remove is noise or higher-order evolution, and N1 cannot claim it either.
3. **Stratification** — by gap (10, 20, 30, 60 min), by scene type (convective,
   stratiform, clear), and by `rho` stratum.
4. **Scale check** — headroom expressed as a fraction of the current model's error on
   the same scenes. A real effect far below the model's own error will not surface in
   an ablation.
5. **Null control** — the same measurements on quiet scenes, where genuine `Sdot` is
   near zero. Capture there estimates how much the quadratic fits noise.

## Pass rule

N1 leads the paper only if **all four** hold:

- **P1 Capture.** On the identifiable stratum (`rho >= 1`), convective scenes, 20-30
  min gaps: the quadratic removes **>= 20%** of midpoint RMSE, with a paired
  bootstrap 95% interval clear of zero.
- **P2 Prevalence.** The identifiable stratum is **>= 2%** of convective-scene pixels
  at those gaps. Below that, the effect is real but too rare to move an aggregate
  metric.
- **P3 Scale.** Headroom on that stratum is **>= 10%** of the current model's RMSE on
  the same scenes. Below that it cannot surface above training noise.
- **P4 Null.** Capture on quiet scenes is **< half** the convective figure. If the
  quadratic fits calm skies nearly as well, it is fitting noise.

## If it fails

Per the dossier's own fallback: N1 stops being the lead claim. The paper leads with
validation against independent instruments (N4) and the flow-artefact diagnostics
(N5), most likely as a letter rather than a full paper. That outcome is recorded, not
retried with adjusted thresholds.

## Data

- GOES-19 `ABI-L1b-RadM`, channel **C13** (10.3 um), 1-minute mesoscale sectors, for
  convective cases. C13 matches the cached training data; C14 belongs to the derived
  motion winds product, not this pipeline.
- Mesoscale sectors are repositioned to follow weather, so each file carries its own
  grid. Geolocation is handled per file; there is no fixed sector grid.
- Sector placement is biased toward active storms, which is why the quiet-scene null
  control is drawn from CONUS 5-minute data instead.
