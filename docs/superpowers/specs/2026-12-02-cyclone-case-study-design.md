# Cyclone Arnab case study — design

## Intent and why

The landing page already documents an open limitation (`LIMITATIONS[2]` in
`content.ts`): INSAT/India validation is blocked because no real INSAT-3DR/3DS
frames have been ingested (MOSDAC access, 0 frames to date). This feature
closes that gap with a concrete, real case: Cyclone Arnab, which formed in the
Bay of Bengal on 26 Oct 2026, stalled just offshore, and made landfall near
Yanam, Andhra Pradesh on 28 Oct 2026 (~100,000 evacuated, gusts to 150 km/h).

The point isn't "look, a cyclone." It's: this sensor's native cadence is
30 minutes; during the stall, a lot can change between two observations; show
the actual 30-minute-cadence frames around the stall and landfall, show what
the model's interpolated (synthetic-flagged) frames fill in between them, and
let the holdout evaluation say — honestly, with real numbers, not a cadence
claim alone (per `LIMITATIONS[1]`, a design principle already on the page) —
whether that interpolation was accurate at exactly the moments that mattered.

This serves two audiences, as decided in conversation:
- **Dashboard**: a real run a technical viewer can inspect frame by frame,
  reusing the existing Error/Motion/Confidence tooling.
- **Landing page**: a narrative section for a non-technical viewer, showing
  the real before/after and naming when a denser cadence would have
  shortened the warning gap around the stall.

## Goals

- One real, holdout-validated INSAT-3DR run covering Cyclone Arnab's
  lifecycle (formation → stall → landfall → weakening), inspectable in the
  existing dashboard exactly like any GOES-19 run.
- A landing-page section presenting that run's real frames (not illustrative
  stand-ins) with a plain-language account of the stall and what the
  reconstructed cadence shows during it.
- `LIMITATIONS[2]`'s status updated from "Blocked" once real frames exist,
  honestly reflecting whatever the holdout numbers actually show — including
  if they're unflattering.

## Non-goals

- Floods and landslides. Established in conversation: INSAT's 30-min thermal
  IR doesn't carry the kind of trackable moving-signal this model's optical
  flow exploits for those hazard types the way it does for a cyclone's
  convective motion. Out of scope for this feature.
- A general "pick any disaster" browser/catalog UI. This is one specific,
  real event, not an index of events — MOSDAC has no catalog to browse
  (established in conversation), so building a picker would invite more
  cases than the data pipeline can actually back.
- A live/automated MOSDAC fetch. Confirmed unimplementable (`mosdac.py`'s
  `fetch_range` always raises by design) — files arrive by the existing
  manual path only.

## Anti-goals

- Presenting a synthetic frame as if it were an observation. Every
  interpolated frame already carries `synthetic=1` end to end
  (`LIMITATIONS[0]`) — this feature must not add any rendering path that
  drops or hides that flag.
- Implying the cadence alone proves anything. `LIMITATIONS[1]` already warns
  against this; the landing copy must tie its claim to the holdout MAE
  numbers, not just "30 → 7.5 min, therefore better."
- Overstating "could have overcome it." Arnab killed people and displaced
  tens of thousands; the copy should say what a faster observation would
  have shown, not claim this model would have prevented the outcome.

## Constraints

- No INSAT-3DR frames exist for this window yet. Blocked on manual MOSDAC
  registration (1–2 business days) and order fulfillment (asynchronous,
  emailed link) — a human step, already handed to you as a walkthrough
  separately from this doc.
- INSAT-3DR's native product here is `routine`, 30-minute cadence
  (`CADENCE_MINUTES` in `mosdac.py`). There is no real 15-minute or
  sub-5-minute INSAT ground truth for this window to hold out against —
  the existing holdout mechanism (`sattsr infer --holdout`) solves this by
  withholding every *n*-th frame of the 30-minute series itself, so the
  withheld frames become real ground truth at synthetic timestamps. No new
  data-fetch capability needs to be built.
- The dashboard's run-loading path is already generic (`App.tsx` fetches a
  run list and any `run_id` renders through the same Metrics/Error/
  Confidence/Motion/Monitor tabs). A new case study should be a new *run*,
  not new dashboard plumbing.

## Approaches considered

1. **Reuse the existing run/dashboard pipeline, add a thin story layer.**
   Produce the case study as an ordinary holdout run
   (`runs/insat-arnab-holdout/`) via the CLI exactly as the README's
   "Checking the output" section already describes, so it appears in the
   dashboard's run picker like any other run. Add small, additive UI: a
   timeline annotation strip (formation/stall/landfall markers) and a short
   intro panel when this run is selected. On the landing page, add one new
   section following the already-established pattern (`OBSERVATION_GAP`'s
   real-frame-pair treatment), not the ground-photo `DisasterStory` pattern.
2. **Bespoke case-study app**, a separate page/route with custom-built
   playback and comparison UI tailored to this one event.
3. **Static pre-rendered bundle** — precompute a self-contained video/JSON
   package server-side, serve it as a standalone lightweight page with no
   live dashboard wiring.

**Decision: Approach 1.** The dashboard's tab system, run picker, and
Error/Motion/Confidence views are already generic and already do everything
a case study needs (frame playback, holdout truth comparison, uncertainty).
Approaches 2 and 3 would duplicate that machinery to produce a worse version
of what already exists, and 3 would also make the "real, inspectable data"
promise weaker, not stronger, by hiding it behind a precomputed artifact
instead of the live dashboard the rest of the Evidence section points at.

## Design

### Data / pipeline
- Order window: 24–29 Oct 2026, `routine` scan mode, `ASIA_MER` sector (per
  the MOSDAC walkthrough already given).
- Once files land in `data/raw/insat/routine/`: `build_manifest.py` →
  `preprocess.py --config configs/insat.yaml` → cache, exactly as the README
  pipeline already works for GOES-19.
- Produce the case study with the existing holdout path:
  `sattsr infer --config configs/insat.yaml --checkpoint checkpoints/insat/best.pt --input cache/insat --from-cache --factor 2 --holdout --out runs/insat-arnab-holdout`
  followed by `sattsr render --run runs/insat-arnab-holdout`. This yields
  `validation.nc`/`validation.json` with real per-frame error against
  genuinely withheld observations spanning the stall — the thing
  `LIMITATIONS[2]` is currently missing.
- If the finetuned INSAT checkpoint doesn't generalize well to this specific
  event, that's a reportable result (consistent with how `RESEARCH_FINDINGS`
  already records negative/mixed outcomes on this page) — not a reason to
  hide or cherry-pick the window.

### Dashboard
- No new tab. The run appears in the existing run picker; Metrics, Error,
  Confidence, and Motion tabs work unmodified against it.
- Add a timeline annotation strip to `Timeline.tsx` (or a thin wrapper
  around it): a small set of labeled markers (formation, stall begins,
  landfall, weakening) sourced from a short static data file keyed by
  `run_id`, so it only renders for this run and doesn't affect any other.
  Left to the builder: exact visual treatment, consistent with the brutal
  design system already in use elsewhere in the dashboard.
- Left to the builder: whether a one-line context banner above the tabs
  ("Cyclone Arnab, 26–29 Oct 2026") is worth adding, or the annotation strip
  alone carries enough context.

### Landing page
- New section, not an extension of `DisasterStory` (that component's
  ground-photo pattern and `GROUND_PHOTO_DISCLAIMER` are specifically about
  *not* being satellite evidence — this is the opposite: real satellite
  frames and real model output, same evidentiary class as `OBSERVATION_GAP`
  and the Evidence section).
- Content: a real frame near the stall (30-min native observation),
  the model's reconstructed frame at the gap, and the real withheld
  observation it's checked against — three-way, same spirit as
  `WIND_VALIDATION_STEPS`'s three-way comparison. Caption states the actual
  MAE for this window plainly, including if it's worse than the GOES-19
  headline numbers.
- CTA into the dashboard's Arnab run, following the existing
  `CTA_BUTTON_LABEL` → "Launch the dashboard" pattern, deep-linked to this
  `run_id` if the dashboard's routing supports a run query param (left to
  the builder to confirm; if not, link to the dashboard generally).
- Update `LIMITATIONS[2]` in `content.ts`: status moves from "Blocked —
  external dependency" to whatever the real holdout result turns out to be,
  with the explanation rewritten to state the real frame count and date
  range instead of "0 frames to date."

### Known gap, not yet resolved
- The Motion tab's wind validation (`WIND_VALIDATION_STEPS`) is scored
  against NOAA's GOES DMW product, which doesn't exist for INSAT. For this
  run, Motion should either fall back to showing only the two in-house
  tracks (observed-pair vs. model-frame) with the NOAA step omitted, or the
  tab should say plainly that the operational reference is unavailable for
  this sensor — not render an empty or misleading fourth column. Builder's
  call which; either keeps the no-silent-gap principle this page already
  holds elsewhere (e.g. `LIMITATIONS[2]`'s own honesty about blocked data).

### What's left to the builder
- Exact copy for the new landing section (headline, body) — follow the
  page's existing tone (plain, numbers-first, limitations stated beside
  claims).
- Exact annotation-strip visual design in the dashboard.
- Whether to deep-link the CTA to the specific run, pending how run
  selection is currently routed.
- The precise formation/stall/landfall timestamps to use as annotations —
  pull from IMD/JTWC advisories once the real imagery is in hand, don't
  guess from the news summary alone.
