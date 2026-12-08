# Pre-registration: INSAT RAFT-lite multi-seed replication (H2-INSAT-RAFT)

Written before any RAFT-lite checkpoint below has been fine-tuned or scored under this
design. Mirrors the discipline `docs/insat-multiseed-preregistration.md` and GOES's
`docs/h1prime-preregistration.md` used for the classical-vs-RAFT question there.

## Why this test exists

`docs/insat-raft-ablation-result.md` found classical flow beats RAFT-lite on INSAT by
+0.14 dB PSNR, cross-sensor-consistent with GOES's H2' (+1.05 dB mean, 3/3 seeds). But
that ablation was explicitly flagged as single-seed, unreplicated -- a weaker claim than
every other margin reported for INSAT. This closes that gap the same way the INSAT
multi-seed replication closed it for H1/H2-INSAT: 3 seeds, each with its own
re-initialisation and re-partition of the archive, analysed by a pre-fixed rule.

## Models

- **Classical arm: frozen, not retrained.** The three checkpoints
  `checkpoints/insat_multiseed_s{1337,2024,7}/best.pt`, already fine-tuned and scored by
  the INSAT multi-seed replication (`docs/insat-multiseed-result.md`), under the current
  (post-dedup-fix) code. Not touched by this test. SHA-256, recorded before this test
  runs:
  - `s1337`: `8a7ad28974f57339a4be46c4e21d8c1b10905e0ee0d2c34da59fb4676b850c9`
  - `s2024`: `bc5fce25aa80d166b5c4c9f63dfcfeda1a4596340fe0d65dc684d999c072083`
  - `s7`: `9015b0e1c690a4bf97e41fb313d063c48ee85468a06316d03fb18174c0d75f5`

  Any checkpoint whose hash differs when this test is analysed is excluded, same
  discipline as `docs/h1prime-preregistration.md`'s frozen six.
- **RAFT arm: fine-tuned fresh for all three seeds**, starting from
  `checkpoints/clean_raft_s{seed}/best.pt` (the GOES-trained RAFT-lite arm for that
  seed -- already on disk for all three seeds). Not reusing
  `checkpoints/insat_raft_s1337/best.pt` from the single-seed ablation, for the same
  reason the classical multi-seed replication didn't reuse the pre-dedup-fix
  `checkpoints/insat/best.pt`: retraining all three seeds under identical, current code
  keeps them comparable to each other, even though in this case the existing
  seed-1337 checkpoint likely already used the corrected code too.

## Data

`configs/insat.yaml`'s existing settings (same archive, same `val_fraction=0.2`,
`test_fraction=0.2`, `split_order=quota`, `split_block=day` as the classical multi-seed
replication), only `seed` varies, to {1337, 2024, 7} -- **the same split each seed
produced for the classical arm**, since both arms share the same base config and the
same per-seed override. This is what makes the frozen classical checkpoints' existing
test-split samples valid for pairing against the new RAFT samples without re-running
Farneback: same seed implies the same day-quota draw implies the same test triplets.

Not `configs/insat_v3.yaml`'s pinned-stratiform split -- this test's classical arm is
the multi-seed replication's checkpoints, which were scored on the v2-style per-seed
splits, not v3.

## Pipeline

For each seed:
1. `sattsr finetune -c <per-seed RAFT config> --checkpoint checkpoints/clean_raft_s{seed}/best.pt`
   -> `checkpoints/insat_raft_multiseed_s{seed}/best.pt`. Same hyperparameters as every
   other INSAT run (10 epochs, lr 5e-5, head LR multiplier 10x, no frozen layers) --
   this test is about architecture and seed/split robustness, not a hyperparameter
   search (that question was separately closed in
   `docs/insat-hparam-search-result.md`, which found the inherited values already
   near-optimal for the classical arm; this test does not re-derive them for RAFT).
2. `sattsr evaluate --methods model` (not `model,farneback`) on that seed's own test
   split. Farneback is not re-evaluated: the classical multi-seed report for the same
   seed already scored Farneback on this exact test split (same seed, same config,
   same split), so its `farneback`-labelled samples are reused directly. Re-running
   Farneback would just reproduce those numbers at real GPU-idle cost (the original
   multi-seed run spent 38-330 minutes per seed on Farneback alone) for no new
   information.

## Rules, fixed before any seed is scored

- **H2-INSAT-RAFT** -- classical beats RAFT-lite: per-seed PSNR delta (classical minus
  RAFT-lite), paired by triplet within each seed's own test split, positive in all 3
  seeds, mean above +0.07 dB (half of the single-seed ablation's +0.14 dB estimate,
  same conservative-bar convention `docs/insat-multiseed-preregistration.md` used for
  H2-INSAT).
- **H3-INSAT-RAFT** -- per-test-day direction, reported, not gated.

Analysed by `scripts/insat_raft_multiseed_analysis.py`, modelled on
`scripts/insat_multiseed_analysis.py`'s `relabel`/`interval_row` pattern, over
`reports/insat_raft_multiseed/` plus the existing `reports/insat_multiseed/finetuned_s{seed}.json`
files for the classical and Farneback samples.

## Threats, stated before the result

- **Each seed's test split is a different 10 days**, same as the classical multi-seed
  replication -- per-seed numbers are not directly comparable to each other, only the
  sign and cross-seed aggregate are.
- **Reusing the classical checkpoints means this test cannot detect any issue specific
  to how they were trained** -- it inherits whatever those checkpoints already are. That
  is intentional (frozen-model discipline), not an oversight: this test's question is
  "does RAFT-lite, fairly retrained under the same recipe, still lose to the classical
  arm already established," not "is the classical arm itself still good."
- **No hyperparameter search for the RAFT arm.** It reuses the recipe tuned (informally)
  for the classical arm, same caveat the single-seed ablation already stated. A
  dedicated RAFT-specific search was not run here, since the ablation and this
  replication both test "does the GOES ordering hold," not "what is RAFT's ceiling."
- **Single-seed ablation's +0.14 dB point estimate sets this test's bar.** If the
  replicated mean comes in well below +0.07 dB or flips sign in any seed, that is
  reported plainly as a weaker or non-replicating result, not reframed.
