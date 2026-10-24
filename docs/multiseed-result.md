# Classical flow is worth +0.84 dB, and the analysis that said otherwise was wrong

> **Two corrections, 2026-10-24.** The result stands; two labels on it do not.
>
> 1. **This is validation evidence, not a final estimate.** The per-seed scores below
>    are each arm's best validation PSNR, and validation also chose `best.pt`. That
>    makes the *comparison* between arms fair -- both were selected the same way on the
>    same unseen weeks -- and makes the absolute values optimistic. A final estimate
>    needs the test split introduced in `docs/evaluation-audit.md`, which no checkpoint
>    on disk predates its own training set for.
> 2. **The seed-1337 pair carries a second difference.** `paper_classical_s1337` was
>    trained before `0aabb0a` and its refiner takes 6 input channels; every other arm,
>    including `paper_raft_s1337`, takes 7. So that pair varies flow source *and* the
>    disagreement channel. The confound runs **against** the winning arm -- classical
>    had less information on that seed and still won by +0.697 dB -- so the direction is
>    safe and the p-value is not clean. Retraining that arm is the repair; dropping it
>    would leave two paired seeds and no usable interval.
>
> The sentence below comparing this with "+0.94 dB measured independently on a fixed
> test set by the `evaluate` path" is withdrawn: that path was scoring 88% training
> frames. See `docs/evaluation-audit.md`.

Three seeds per arm, week-blocked splits, identical data and schedule. The seed
controls both weight initialisation and which weeks are held out, so the two sources
of run-to-run variance move together, which is the honest coupling: a result that
survives only one particular choice of held-out weeks is not a result.

## Result

| arm | seed 1337 | seed 2024 | seed 7 | mean | sd |
|---|---|---|---|---|---|
| classical flow | 41.31 | 41.50 | 39.70 | 40.837 | 0.989 |
| learned RAFT-lite | 40.62 | 40.84 | 38.54 | 40.000 | 1.269 |

Per-seed difference: **+0.69, +0.66, +1.16 dB**.

**Paired mean +0.837 dB, sd 0.280, 95% CI [+0.14, +1.53], t = 5.17 on 2 df, p = 0.036.**

~~Consistent with the +0.94 dB measured independently on a fixed test set by the
`evaluate` path, where the same two checkpoints scored 40.13 and 39.27 dB against a
shared Farneback baseline of 39.43.~~ **Withdrawn:** that `evaluate` run scored 88%
training frames, so it is not independent corroboration of anything.

## The analysis error, recorded because it nearly inverted the conclusion

The runner first reported **"NOT separable from seed noise"**: unpaired t = 0.90,
p = 0.419, pooled sd 1.609. That verdict was wrong, and the fault was in the analysis
rather than in the experiment.

The two arms are **paired by seed**. The same seed produces the same week split for
both, so every comparison is within-split. An unpaired test discards that structure
and charges the between-split variance against the effect. Pairing removes **83%** of
the variance: sd 1.609 unpaired against 0.280 paired.

The tell was visible before any arithmetic. Both arms have seed 7 as their worst run,
39.70 and 38.54. That is a hard set of held-out weeks, not an unstable model -- and
week-blocking is precisely what makes split difficulty this visible. An unpaired test
reads that shared difficulty as noise.

The general lesson: **a paired design requires a paired test**, and reporting the
unpaired number would have retracted a real effect.

## Limits

Three seeds, two degrees of freedom. The interval is wide and p sits just inside 0.05.
Five seeds is about two hours of compute and would tighten it materially; that should
be done before publication. Single sensor, 2,026 training triplets, 259 validation
triplets per split.

The spread across seeds -- about 1 dB on each arm -- is itself a finding worth
reporting: on this dataset, **which weeks are held out matters more than which flow
estimator is used**. Any single-split result in this literature, including the ones
this project published earlier in its own history, should be read with that in mind.

## The statistical unit, stated plainly

Asked of this result directly, because "p = 0.036" is doing more work in a reader's
head than the design can support.

- **Unit of analysis: the seed.** n = 3. Each seed contributes exactly one paired
  difference (+0.697, +0.662, +1.163 dB). Scenes and pixels are *not* units here --
  they are correlated within a split, and treating them as independent is the mistake
  `src/sattsr/eval/benchmark.py` now exists to prevent.
- **Test:** paired t on three differences, 2 df. The assumption is that those three
  differences are normally distributed, which at n = 3 cannot be checked. A sign test,
  which assumes almost nothing, gives the best it can at n = 3: **p = 0.25** two-sided
  (0.125 one-sided). Three out of three in the same direction is simply not much
  evidence on its own; the t-test's 0.0349 is buying its strength from the assumption
  that the three differences are normal, and that assumption is untested.
- **Not pre-registered.** G2, G3 and G4 fixed their thresholds in git before any data
  was fetched. This comparison did not. The paired analysis is correct *by design* --
  the same seed produces the same split for both arms, so the pairing was determined
  before any number was seen -- but it was *performed* after the unpaired test returned
  a null. Choosing an analysis after seeing a result is the pattern that inflates
  p-values, and nothing about this one's correctness removes that it happened in that
  order.
- **Not the only comparison made on this data.** Flow source, curriculum, continuous
  time, refinement depth and the variance head were all measured on the same archive.
  Five comparisons, one at p = 0.036: a Bonferroni correction puts that at 0.18, and
  the other four were all null. The effect is the largest of the five by a wide margin
  and the only one with a mechanism argued in advance, which is why it is the one
  carried forward -- not because 0.036 clears a threshold.

**How this should be cited.** "+0.84 dB on three paired seeds, 95% CI [+0.14, +1.53],
the largest of five architectural factors tested, four of which were null." Not "a
statistically significant improvement". The repair is more seeds and a pre-registered
replication on the test split, not a firmer adjective.
