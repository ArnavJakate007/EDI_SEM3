# Invention disclosure: provenance for AI-generated scientific observations

Two mechanisms, both implemented and tested, framed as process claims. Neither is a
model architecture, and that is deliberate: the model here is assembled from published
components and is not the defensible part.

**A caution to carry into any filing.** Novelty and non-obviousness are not assessed
here. Provenance marking of derived data has substantial prior art in metadata
standards -- CF conventions themselves carry `source`, `history` and `comment`
attributes intended for exactly this purpose -- and a patent attorney should search
that space before any money is spent. What follows describes what was built and why,
not a claim that it is patentable.

## The problem both mechanisms address

A temporal interpolator emits frames that look exactly like observations. They are
plotted on the same colour scale, written in the same file format, and consumed by the
same downstream tools. Nothing about a synthetic brightness temperature distinguishes
it from a measured one once it leaves the process that made it.

That is a safety problem specific to AI-generated *observations*, as distinct from
AI-generated predictions. A forecast is understood to be a model output. A satellite
image is understood to be a measurement. An interpolated satellite image is presented
in the visual language of the second while having the epistemic status of the first,
and the literature has no published study of error propagation from AI-generated
synthetic observations into downstream weather models.

## Mechanism 1 -- provenance that cannot be omitted

**What it does.** Every emitted product carries a per-frame `synthetic` flag and a
human-readable warning string stating that flagged frames are AI-generated and are not
observations.

**What makes it a mechanism rather than a convention.** The flag is not applied by the
code that generates frames. It is applied by the single writer through which every
product must pass, and the writer requires the flag as a positional argument whose
length must match the frame count -- a mismatch raises rather than defaulting. There is
no code path that emits a product without the marking, so omission is a structural
impossibility rather than a discipline that erodes.

**Implementation.** `src/sattsr/io/writer.py`, CF-1.8 NetCDF, `synthetic` as an
`int8` variable alongside the brightness-temperature variable, with the warning text
as a file-level attribute. Round-trip reading returns frames and their flags together,
so the marking cannot be separated from the data by the project's own tooling.

**Claim shape.** A method of emitting derived scientific data products in which the
provenance marking is enforced at a single serialisation boundary that all products
traverse, such that the generating code cannot produce an unmarked product.

## Mechanism 2 -- disclosing the observational basis of a derived label

**What it does.** When a classification is computed for a frame -- here, a cloud type
-- the product records not only the label but the basis on which it was derived, as
one of three states:

| basis | meaning |
|---|---|
| `observed` | the frame is real, classified with its nearest real neighbours |
| `bracketing_observations` | the frame is synthetic; the label comes from the real observations on either side, never from synthetic pixels |
| `insufficient_observations` | fewer than two real observations available; no label is reported at all |

**Why this is more than a flag.** The third state is the substantive part. A system
that simply marks a label "derived from synthetic data" still emits the label. This one
declines to emit a classification when the observational support is absent, rather than
producing a plausible value with a caveat attached. And in the second state the
classifier is run on the *bracketing real observations* rather than on the synthetic
pixels, so an AI-generated pixel never feeds a downstream scientific label even
indirectly.

**Surfacing.** The basis is displayed in the user interface next to the label, not
only recorded in the file. A disclosure that exists solely in a JSON field nothing
renders is not a disclosure to the person acting on the information.

**Implementation.** `src/sattsr/infer/frame_metadata.py`, constants
`BASIS_OBSERVED`, `BASIS_BRACKETING`, `BASIS_INSUFFICIENT`, with the bracketing frame
indices recorded alongside so the provenance is auditable after the fact.

**Claim shape.** A method of annotating a derived classification with the
observational basis of its inputs, in which a classification whose inputs include
synthesised data is computed from the bracketing measured data instead, and in which
absence of sufficient measured support suppresses the classification rather than
qualifying it.

## Why these two belong together

The first establishes that a product is synthetic. The second establishes what a
*derived quantity* computed from that product may legitimately claim. Marking alone is
insufficient, because downstream products computed from marked data routinely lose the
marking at the first aggregation step. The second mechanism is what stops the
provenance being laundered by a classifier.

## Status

Both are implemented, tested and in use in the project's own pipeline rather than
being proposals. Neither has been assessed for prior art.
