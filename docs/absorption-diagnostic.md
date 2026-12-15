# Physics terms can be absorbed by the blend they are added to

Written for reviewers and for whoever writes the methods section. This is the
methodological contribution from `g2-result.md` and `g3-result.md`, stated on its own
because it is not specific to satellites: it applies to any frame interpolator that
adds a physically motivated term alongside a learned blend.

## The claim

A learned visibility blend can reproduce a physics term's contribution almost exactly,
so removing that term from such a model can show no loss of accuracy **whether or not
the term was carrying real signal**. An ablation that removes it therefore does not
test what it appears to test.

We have found no paper making this claim, in computer vision or elsewhere. The nearest
work is in physics-informed coefficient learning, where a reference-free diagnostic
shows good held-out error is no evidence the physics was recovered (identified
diffusivity ~30% off at 2% noise, with in-domain error only ~1.4x the noise). That
paper is about a coefficient being wrong, not about one learned component absorbing
another, and it explicitly does not discuss absorption or claim ablations mislead.

## Setup

Write the interpolated frame as a blend of two warped neighbours plus whatever the
physics term contributes. With endpoints pinned and a source varying linearly in time
along motion paths, integration gives

```
T_t = (1-t)·W(I0) + t·W(I1) − ½·Δt·Ṡ·t(1-t)
```

The constant-rate part of the source is fully determined by the endpoints and
contributes nothing beyond the warped linear blend. The whole physical content is the
`t(1-t)` curvature term. (The `t(1-t)` form itself is not novel — a physics-informed
temporal interpolation preprint uses the same parabolic boundary schedule — but here
it is derived from the source model rather than chosen.)

Now give the model a Super SloMo visibility blend, with per-pixel maps `V0`, `V1` that
do not depend on `t`:

```
Î_t = [(1-t)·V0·W(I0) + t·V1·W(I1)] / [(1-t)·V0 + t·V1]
```

Where `V0 = V1` this reduces exactly to the linear blend, which is why it looks safe.

## The measurement

Sweeping the visibility ratio `r = V1/V0` and fitting it to a target curvature of
amplitude `c`, the blend reproduces the `t(1-t)` shape at **cosine similarity above
0.99**, and absorbs:

| endpoint gap ⎮T1−T0⎮ | curvature | absorbed |
|---|---|---|
| 40 K | 4 K | 96% |
| 10 K | 4 K | 93% |
| 5 K | 4 K | 85% |
| 2 K | 4 K | 66% |
| 0.5 K | 4 K | 27% |

A visibility imbalance of 5-22% (`r` = 1.05 to 1.22) is enough. The absorption is
weak only where the endpoints are nearly equal — non-monotonic evolution, where the
interior leaves the chord but the ends agree.

## Two consequences, and the second is the one that matters

**As an ablation warning.** Removing the physics term from a model that also has a
free blend tests nothing on monotonic pixels, because the blend simply re-fits. The
measured absorption is the size of the error this introduces.

**As a headroom calculation.** Absorption is strongest exactly where the curvature is
largest. At 0.5 K endpoint gaps only 27% is absorbed, but a 0.5 K curvature is worth
almost nothing; at 40 K gaps, where the term would carry real error, 96% is already
banked by a component the model has for free. An explicit physics term is therefore
not merely hard to identify — it is competing for a residual that has already been
spent. In this project that argument retired the physics branch independently of
whether the term was predictable at all.

## What to do instead of the obvious fix

The tempting response is to bound the output to the per-pixel endpoint bracket
`[min(W0,W1), max(W0,W1)]`, making the blend's limit explicit. **Do not.** It imposes
precisely the wrong property: a cloud top intensifying between two scans is physically
expected to be colder than both of them, and bracket-clamping deletes exactly the
cases a convective interpolator exists to capture.

Note also that no mainstream 2024-2026 method is actually a pure convex blend. The
RIFE lineage — and EMA-VFI, IFRNet and VFIMamba, which reuse its synthesis head —
all end in `clamp(merged + residual, 0, 1)` with the residual spanning the full range,
so a pixel where both warped frames read 0.2 can legally come out at 1.0. The
boundedness critique applies to the blend stage in isolation, not to any composite
model in current use, and a paper must not claim to have escaped a limitation it never
had. What makes absorption possible is that same residual: the component that escapes
the bound is the component that swallows the physics.

## Proposed diagnostics

Three checks, none requiring a second training run:

1. **Absorption sweep.** Before trusting an ablation, fit the model's own blend to the
   physics term's analytic shape and report what fraction it reproduces, stratified by
   endpoint gap. Below roughly 70% the ablation is informative; above it, it is not.
2. **Stratify by `rho = D/G`** — interior excursion over endpoint gap. The physics term
   is identifiable only where `rho` is near or above 1. Reporting an aggregate figure
   mixes the regime where the term can be identified with the regime where it cannot.
3. **Zero-curvature null.** Trajectories with the term set to exactly zero plus noise
   at the residual level. Apparent capture there was -5% at a 20-minute gap against
   70.7% on real convective data, which is what licenses reading the real number as
   structure rather than overfitting.

## Limits of this result

The sweep is analytic, over a one-parameter family at a single pixel; it shows what the
blend *can* represent, not what a trained network does represent. The 57-63% headroom
and the predictability ceiling behind the second consequence come from GOES-19
mesoscale C13 over 19 days, held out by day, which is one sensor and one channel. The
`rho >= 1` stratum was about a quarter of convective pixels in that sample. Whether
the same absorption fractions hold for other blend parameterisations — in particular
PerVFI-style learned feature blending, or free-synthesis decoders with no blend term at
all — is untested.
