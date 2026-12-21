# SatTSR Frontend Redesign --- Final Plan v2

## Orbital Research / Midnight Atmosphere

**Repository:** https://github.com/ArnavJakate007/sattsr-thermal-interpolation\
**Base branch:** `feat/temporal-super-resolution`\
**Working branch:** `feat/sattsr-frontend-redesign`\
**Target:** 12--15 focused hours\
**Delivery structure:** Four phases, four milestone commits\
**Plan status:** Final working specification, subject to the short local
audit below

------------------------------------------------------------------------

# 1. Executive direction

Redesign SatTSR into a polished, distinctive scientific workspace for
meteorologists, satellite researchers and Earth-observation users.

The interface should feel: - Scientific and trustworthy. -
Space-inspired without looking like a game or military command centre. -
Immersive at key moments, calm during detailed work. - Visually
interesting without flooding the screen with panels, numbers or
animation. - Fast and readable during long research sessions.

The central product journey is:

**Observe → Reconstruct → Compare → Validate → Understand**

The main priority is the research workspace. The landing page matters,
but it must not consume time needed for scientific interactions and
regression testing.

## Scope principle

The 12--15-hour target is an MVP redesign, not a promise to implement
every idea from the original brainstorm. The sprint prioritises a
coherent visual system, a better workspace and a small set of useful
research interactions. Complex or uncertain features are explicitly
deferred.

------------------------------------------------------------------------

# 2. Repository audit --- findings from the current base branch

This section records the source-level audit of
`feat/temporal-super-resolution` at commit:

`c3d70caada61d4b527109016f458e198229842c0`

The GitHub branch `feat/sattsr-frontend-redesign` was also checked and
exists remotely at the same starting commit. The local screenshot showed
a clean working tree and the correct branch. The terminal output showed
that the push command reported successful upstream setup.

**Audit limitation:** this was a source/repository inspection through
GitHub. No local `npm install`, frontend test, build, Python test or
browser session was executed as part of this audit. Claude Code must run
those locally before changing code.

## 2.1 Existing frontend architecture

The repository already has a substantial React application. Do not
create a new app or replace the current architecture.

-   React 19
-   TypeScript
-   Vite
-   React Router
-   Framer Motion
-   GSAP
-   D3 packages
-   Chart.js and chartjs-plugin-zoom
-   Leaflet
-   Vitest and Testing Library
-   axe-core
-   Existing Inter, Inter Tight, Space Grotesk and IBM Plex Mono fonts

**Three.js is not currently a dependency.** Adding it is optional and
only justified if the landing-page hero still has time after the
workspace and research features are complete.

The frontend dependencies do not list a Three.js package. Do not assume
it is already installed.

## 2.2 Existing routes and landing page

Existing routes: - `/` --- landing page - `/dashboard` --- research
dashboard

The landing page already has a full narrative structure: - Hero -
Observation gap - Architecture - Evidence - Research findings -
Limitations - Disaster story - CTA - Footer

The current hero uses a real Earth photograph with an explicit
illustrative credit. The landing page intentionally uses a dark hero and
CTA with light editorial sections between them. It is already more
developed than a generic placeholder landing page.

**Decision:** preserve the content, research narrative, image credits
and existing landing-page tests. Improve the hero and transitions only
after the dashboard work. Do not rebuild the landing page from scratch
or duplicate the dashboard's frame player.

## 2.3 Existing dashboard

The current dashboard already includes: - Header with run selection,
mode and theme controls. - Run sidebar and sensor filters. -
Canvas-based frame player. - Original / interpolated series selection. -
Frame playback, stepping, speed control and keyboard shortcuts. -
Timeline with frame indices, timestamps, thumbnails, hover metadata and
keyboard support. - Contextual frame inspector. - Geographic map. -
Export panel. - Metrics, Error, Confidence, Motion and Monitor tabs. -
Error, variance and flow overlays. - Pixel inspection. - Mobile drawers
and responsive layout handling.

The current dashboard uses a three-column shell with a 280px left
sidebar, central player and 280px right inspector on desktop. Its
component styling is neo-brutalist, with thick borders, hard shadows and
flat accents.

**Decision:** retain the working functionality and data flow. Replace
the visual system and reorganise the information hierarchy in place. Do
not rewrite the player, timeline, maps, charts or analysis modules
without a demonstrated need.

## 2.4 Existing API and scientific data

The FastAPI backend already exposes relevant routes, including: -
`/api/runs` - `/api/runs/{run_id}` -
`/api/runs/{run_id}/frames/{index}.png` - Frame metadata -
`/field/{kind}` raw field endpoint - `/validation` - `/report` -
`/head-to-head` - Charts - AMV / motion data - Health and ingest
status - NetCDF and batch exports - GIF and WebP animation endpoints

The field endpoint supports model, variance and holdout reference
fields, including Farnebäck. Raw fields are returned as float32 Kelvin
data, with NaN for missing pixels.

The frontend `useFields` hook has a bounded cache (18 entries). In the
current dashboard, Farnebäck data is requested in the player when the
user is inspecting a frame and the frame has holdout truth. The Error
tab separately requests model, truth and Farnebäck fields when the
selected frame has a validation record.

**Implication for the advantage map:** the data path exists. The feature
should reuse the existing API and field cache. It must request Farnebäck
only when a valid holdout frame is selected and the advantage map is
actually active. Do not add a new backend route unless local inspection
proves the existing field route cannot support it.

## 2.5 Existing uncertainty implementation

The project already supports: - Optional variance head. - `bt_variance`
field. - Variance overlay. - Confidence summary and histogram
utilities. - Reliability diagram and holdout calibration data.

Variance is not available for every run or every model checkpoint. The
interface must keep the existing unavailable state.

The calibration evidence has limitations, including under-claiming error
in deep convection and dependence on the evaluation split used. The UI
must carry a clear caveat beside the uncertainty visualisation. Do not
describe the variance layer as universally calibrated confidence.

## 2.6 Existing exports and provenance gap

The WebM recorder is frontend code: -
`web/frontend/src/hooks/useCanvasRecorder.ts` - It captures the frame
player's canvas with `canvas.captureStream()` and `MediaRecorder`. - The
current recorder records the canvas, but the source inspection did not
show a provenance stamp being drawn into the recorded pixels.

GIF generation is in: - `src/sattsr/viz/frames.py`

Animated WebP generation is in: - `src/sattsr/infer/export.py`

These Python paths assemble animation frames from rendered PNGs. The
inspected source did not show a permanent synthetic/run provenance stamp
being composited into those animation pixels.

**Decision:** 1. Add an explicit provenance stamp to WebM recording in
the frontend. 2. Add a small, isolated Python export change for GIF/WebP
only if it can be completed and tested within the export task. 3. If
GIF/WebP stamping cannot be implemented and verified within the time
budget, hide or disable those animation download actions rather than
claiming the files are provenance-safe. 4. Do not change NetCDF
scientific values or metadata semantics as part of visual watermarking.
5. Test the actual exported files, not only the visible UI.

The stamp should identify the run and clearly distinguish observed from
synthetic frames. It must not imply that an observed frame is synthetic
or vice versa.

## 2.7 Existing static bundle and build pipeline

`web/frontend/vite.config.ts` builds directly into `web/static/`: -
Output directory: `../static` - Stable entry names: `app.js`,
`styles.css` - Chunk and asset files are emitted under `web/static/`

`web/app.py` serves the built static bundle. The README explicitly says
the rebuilt `web/static/` must be committed with frontend source changes
because `tests/web` checks for a stale bundle.

**Decision:** every milestone that changes frontend source must rebuild
`web/static/` and include the generated bundle in the same commit. Do
not treat generated bundle changes as accidental noise.

The current `web/frontend/package.json` defines: - `npm run dev` -
`npm run build` --- TypeScript check followed by Vite build -
`npm run typecheck` - `npm test` --- Vitest

The audit tree did not show a frontend package lockfile. Verify the
local checkout before installing packages. Do not introduce a new
lockfile or dependency churn unless required.

## 2.8 Existing accessibility and visual tests

The frontend has: - `src/lib/accessibility.test.ts` -
`src/lib/contrast.ts` - `src/hooks/useForceDarkTheme.test.ts` -
`src/lib/uncertainty.test.ts` - `src/lib/phase2.test.ts` - Additional
component and landing-page tests.

The accessibility test reads the actual `tokens.css`, checks WCAG
contrast for light and dark themes, checks accent text contrast, border
visibility and colour-map behaviour under colour-vision simulations.

**Decision:** preserve and update these tests to validate the new token
system. Do not remove or weaken them just to make the redesign pass.
Also preserve the landing page, route, playback, field, map, legend and
component tests.

------------------------------------------------------------------------

# 3. Design system --- Midnight Atmosphere

## 3.1 Overall visual direction

Use a calm space-inspired palette. The dashboard should use deep
blue-grey surfaces rather than pure black. The landing page may retain
its current editorial rhythm: dark immersive hero/CTA with lighter
research sections.

The whole product must feel like one identity even when the landing page
and dashboard use different surface treatments.

## 3.2 Base palette

These are proposed starting tokens. Verify contrast in the actual app
and adjust if the tests require it.

  Role                    Colour
  ----------------------- -----------
  Deep space background   `#081725`
  Main panel              `#102638`
  Elevated panel          `#19384B`
  Primary text            `#E6F0F5`
  Secondary text          `#9BB1BE`
  Neutral ice accent      `#DCE8EF`
  Atmospheric blue        `#76AFC2`
  Subtle teal             `#65B9A7`

Avoid pure black, harsh white, excessive glow and high-saturation
accents across every component.

## 3.3 Semantic data colours --- keep meanings separate

Brand accents and scientific state colours must not be confused.

  -----------------------------------------------------------------------
  Meaning                 Proposed colour         Rule
  ----------------------- ----------------------- -----------------------
  General interface       Ice-white / steel-blue  Neutral UI emphasis;
  accent                                          not a data-state label

  Synthetic frame         Cyan `#55C6DA`          Synthetic provenance
                                                  only; dashed
                                                  marker/border plus text

  Held-out truth          Amber `#D6AD68`         Held-out truth only

  Model advantage         Green-teal `#56B99A`    Model lower error

  Baseline advantage      Violet `#A88AD8`        Farnebäck lower error

  Approximately equal     Neutral grey `#8194A1`  Within a declared
                                                  tolerance

  Critical error / alert  Muted red `#D87575`     Error and critical
                                                  warning only
  -----------------------------------------------------------------------

Do not rely on colour alone. Pair states with text, line style, icons or
patterns. Check the synthetic cyan against every thermal colormap; never
recolour the scientific raster itself to force the semantic system to
fit.

The advantage-map palette must remain distinct from the held-out-truth
marker.

## 3.4 Typography

Reuse existing font packages: - Inter for interface text. - Inter Tight
for selected display headings if appropriate. - Space Grotesk for
technical/display labels where it improves hierarchy. - IBM Plex Mono
for timestamps, coordinates, run IDs and numeric values.

Do not add fonts unless there is a clear gap.

## 3.5 Layout density rules

Drop the unmeasurable target of "80--85% of OrbitTrack density". Use
concrete rules:

-   At most four key metrics visible by default in a summary area.
-   One dominant visual focus: the thermal viewport.
-   Advanced metadata belongs in contextual or collapsible panels.
-   Keep text comfortably readable; do not shrink labels to fit.
-   The inspector should show relevant information for the selected
    frame, not every possible field.
-   The timeline is compact by default and can expand for detailed
    inspection.
-   Avoid more than three major visual zones at once.
-   On smaller screens, use drawers and stacked panels rather than
    squeezing three columns.

------------------------------------------------------------------------

# 4. Main workspace information architecture

## 4.1 Three-zone research workspace

### Left navigation / run rail

-   Compact navigation.
-   Run selection.
-   Sensor filter.
-   Experiment access.
-   System status.

### Central research stage

-   Large thermal viewport.
-   Playback and frame controls.
-   Overlay controls.
-   Comparison mode.
-   Geographic context when useful.
-   Temporal timeline.

### Right contextual inspector

-   Frame timestamp and provenance.
-   Sensor and run details.
-   Pixel inspection.
-   Coverage and data quality.
-   Variance information when available.
-   Relevant comparison statistics.

The inspector should be collapsible and context-aware.

## 4.2 Analysis navigation

Retain all current analysis functionality but present it in a clearer
workflow:

  -----------------------------------------------------------------------
  Area                                Existing capabilities
  ----------------------------------- -----------------------------------
  Explore                             Frame player, timeline, overlays,
                                      pixel inspection, map

  Compare                             Error inspection,
                                      truth/model/Farnebäck comparison,
                                      advantage map

  Uncertainty                         Variance overlay, confidence
                                      summary, reliability diagram

  Experiments                         Metrics, reports, run metadata and
                                      research receipts

  Operations                          Motion and monitor/health views
  -----------------------------------------------------------------------

This is an information architecture, not a mandate to delete or rewrite
the existing tabs. Preserve every useful existing function.

------------------------------------------------------------------------

# 5. Signature research interactions

The first sprint focuses on interactions that can use existing frame
images, metadata and field endpoints.

## 5.1 Temporal microscope --- priority

A zoomable timeline over frames that already exist in the selected run.

-   Zoom into a selected temporal interval.
-   Show existing intermediate synthetic frames at higher detail.
-   Keep observed, synthetic and held-out truth states distinct.
-   Selecting a frame updates the viewport and inspector.
-   Support mouse, touch and keyboard controls.

**Scientific limitation must be visible:** this tool zooms into the
frames already present in the run. It does not create arbitrary new
temporal resolution or generate new frames.

Do not add a confidence gauge or compounding error estimate unless the
model/evaluation pipeline provides a valid estimate.

## 5.2 Comparison lens --- priority

A draggable lens over the main thermal viewport.

The main view shows the selected primary layer. The lens can reveal an
available comparison layer: - Held-out truth. - Model. - Farnebäck
baseline. - Absolute error. - Predicted variance.

Requirements: - Use only fields available for the selected run/frame. -
Show an explicit unavailable state when required fields are absent. -
Calculate local statistics from canvas data or a Worker. - Do not put
expensive pixel loops or per-pointer-move calculations into React
state. - Throttle pointer updates with requestAnimationFrame if
needed. - Provide a split-view fallback if the lens becomes unreliable
or exceeds the time budget.

## 5.3 Model-vs-baseline advantage map --- priority, conditional on data

Only available for holdout frames with matching ground truth and
Farnebäck data.

-   Fetch model, truth and Farnebäck fields through the existing field
    API.
-   Reuse `useFields` and its cache where possible.
-   Request Farnebäck only when the advantage map is active and the
    selected frame is eligible.
-   Compare absolute error per tile.
-   Show model-better, baseline-better and approximately-equal tiles.
-   Show the size of the local margin, not only a winner label.
-   Make the neutral tolerance explicit and documented.
-   Use grey for invalid/missing pixels.
-   Show a clear empty state for non-holdout runs or frames without
    truth.

Do not present a pooled 0.08 K-scale improvement as if every tile has a
strong winner. Many tiles may be approximately equal.

### Required calculation tests

Add unit tests using planted arrays: - A tile where the model is known
to be better. - A tile where Farnebäck is known to be better. - A tile
within the neutral tolerance. - A tile with NaN/invalid pixels. - A tile
with no valid samples.

Test the exact tolerance and margin calculation.

## 5.4 Uncertainty field --- priority

-   Use the actual predicted variance field.
-   Convert variance to standard deviation correctly where the UI
    displays sigma.
-   Show an unavailable state when the run has no variance head or the
    selected frame has no field.
-   Preserve the existing reliability diagram and holdout calibration
    workflow.
-   Put a permanent caveat beside the variance view:

**"Predicted σ is not a guarantee of error. Current calibration may
understate error in deep convection; interpret with care."**

Do not add random jitter, artificial noise or a fabricated ensemble
effect.

## 5.5 Research receipts --- simplified, if time permits

A contextual drawer for a reported metric or run, showing available
evidence: - Dataset and sensor. - Evaluation split. - Time interval. -
Sample count. - Checkpoint. - Baseline. - Seed. - Git commit. - Metric
definition. - Report status or provisional status if recorded.

Do not invent missing metadata or claim that a run is reportable if the
source does not say so.

## 5.6 Explicitly deferred

Do not implement in this sprint: - Cloud-object tracking probe. -
Long-exposure cloud evolution. - Research challenge / perceptual
study. - Automatic event chapters. - Command palette. - Full 3D
dashboard. - New ML functionality. - Backend API redesign.

These can be revisited after the core redesign is stable.

------------------------------------------------------------------------

# 6. Landing page --- preserve first, enhance later

The landing page already has a substantial research narrative and a real
Earth image with a credit. Keep that content and its tests.

## 6.1 Hero direction

Create a more immersive orbital atmosphere: - Slow parallax or
camera-like movement. - Subtle atmospheric lighting. - Satellite
silhouette built from Three.js primitives if Three.js is approved. -
Clear project title and CTA. - A concise visual showing the observation
gap and reconstructed intermediate frames.

## 6.2 Strict implementation order

1.  Preserve the existing hero and add a polished static/2.5D treatment
    first.
2.  Make sure the hero works without WebGL.
3.  Only after workspace and research tools are stable, consider
    Three.js.
4.  If Three.js is added, lazy-load it only on `/`, not in the dashboard
    bundle.
5.  Build the satellite from primitives; do not depend on
    finding/downloading an external 3D model.
6.  Pause rendering when off-screen or when the page is hidden.
7.  Respect reduced-motion preferences.
8.  Keep all existing image credits and scientific labels.

Three.js is not currently installed. Do not add it if doing so threatens
the schedule. A well-executed static/2.5D hero is an acceptable sprint
result.

------------------------------------------------------------------------

# 7. Export provenance requirements

Provenance is a scientific integrity requirement, not decorative polish.

## 7.1 WebM

The existing WebM recorder captures the player canvas. Add a
recorder-specific visible stamp to the recorded pixels: - SatTSR / run
ID. - Frame timestamp. - Observed or synthetic status. - Explicit
"SYNTHETIC --- MODEL GENERATED" label for synthetic frames.

Do not stamp every frame as synthetic. The stamp must reflect the actual
frame metadata.

The stamp should be included in the recorded video itself, not only in a
DOM badge outside the canvas.

## 7.2 GIF and WebP

The current GIF and WebP generation paths are Python-side and assemble
PNG frames. A small, isolated export-only change is allowed to add the
same provenance treatment.

-   Keep scientific source frames unchanged.
-   Composite the provenance stamp onto export copies.
-   Preserve frame-specific observed/synthetic status.
-   Add tests that inspect generated output frames or pixels.
-   Do not change NetCDF data or scientific calculations.

If reliable GIF/WebP stamping cannot be completed within the export time
allowance, hide/disable those animation download actions and state why.
Do not ship an animation export that can lose the required provenance.

------------------------------------------------------------------------

# 8. Technical guardrails

-   Keep React 19, TypeScript and Vite.
-   Keep the existing FastAPI contracts.
-   Keep the ML and inference pipeline unchanged.
-   Do not create a second React app.
-   Do not migrate to Tailwind or shadcn just for the redesign.
-   Do not add libraries without a clear reason.
-   Keep Three.js isolated to the landing page and lazy-loaded if used.
-   Preserve the existing canvas frame player.
-   Preserve the existing field cache and data types.
-   Use canvas or a Worker for pixel-heavy calculations.
-   Keep the current chart and map implementations unless there is a
    specific limitation.
-   Do not use fake run data or placeholder metrics in the real
    dashboard.
-   Clearly distinguish illustrative landing-page imagery from actual
    satellite observations.
-   Do not weaken tests to make a redesign pass.

------------------------------------------------------------------------

# 9. Four-phase implementation schedule

**Total target: 12--15 hours.** This is a constrained MVP target, not a
guarantee that every optional feature will fit. Keep the order below. If
time runs short, cut optional features rather than compromising the core
workflow.

## Phase 1 --- Design tokens and workspace shell

**Time budget: 3--3.5 hours**\
**Commit:** `feat(ui): add midnight design system and workspace shell`

Tasks: - Audit current component usage locally before editing. - Replace
neo-brutalist tokens and primitives with Midnight Atmosphere. - Resolve
semantic colour meanings. - Update light/dark contrast tokens and
tests. - Redesign header, navigation rail and three-zone workspace
shell. - Redesign panel, badge, button, tooltip and modal primitives. -
Keep the frame player and timeline behaviour intact. - Make the layout
calmer and less information-dense. - Keep at most four key metrics
visible by default. - Preserve keyboard navigation, responsive drawers
and reduced-motion support.

Acceptance: - Landing page and dashboard routes still load. - Run
selection works. - Frame playback, stepping, speed, timeline scrubbing
and keyboard shortcuts work. - Inspector and map still work. - Existing
tabs remain accessible. - New token contrast tests pass. - No scientific
API or ML changes.

## Phase 2 --- Core research interactions and export provenance

**Time budget: 4.5--5 hours**\
**Commit:** `feat(ui): add comparison and temporal research tools`

Priority: 1. Uncertainty caveat and variance visual treatment. 2.
Temporal microscope over existing frames. 3. Comparison lens using
existing fields. 4. Advantage map for eligible holdout frames. 5. WebM
provenance stamp. 6. GIF/WebP provenance stamp if the bounded Python
change fits. 7. Simplified research receipts only if time remains.

Acceptance: - Every tool handles missing data clearly. - Advantage map
only works with valid holdout truth and baseline fields. - Neutral
tolerance and margin are displayed. - Planted calculation tests pass. -
Temporal microscope does not imply new arbitrary frame generation. -
Lens does not cause heavy React state updates on pointer movement. -
Uncertainty caveat is visible. - Exported WebM contains the correct
frame-specific stamp. - GIF/WebP are either correctly stamped and tested
or hidden.

## Phase 3 --- Landing page and motion polish

**Time budget: 2--2.5 hours**\
**Commit:** `feat(ui): enhance orbital landing experience`

Tasks: - Preserve the existing research narrative and evidence
content. - Improve hero hierarchy and visual atmosphere. - Add
restrained parallax and transitions. - Add static/2.5D orbital treatment
first. - Add a primitive-built satellite and lazy-loaded Three.js only
if time remains. - Ensure the dashboard bundle does not load Three.js. -
Preserve image credits. - Keep reduced-motion and WebGL fallback
behaviour.

Acceptance: - Existing landing-page tests pass. - CTA navigates to
`/dashboard`. - Landing page does not claim illustrative visuals are
live data. - Hero works without WebGL. - Motion is restrained and does
not block content.

## Phase 4 --- Regression, bundle build and delivery

**Time budget: 2.5--3 hours**\
**Commit:** `chore(ui): verify and ship frontend redesign`

Tasks: - Run frontend typecheck. - Run Vitest suite. - Run accessibility
and contrast tests. - Run the Vite production build. - Confirm
`web/static/` is regenerated. - Run relevant Python web tests,
especially static-bundle tests. - Verify playback, overlays, maps,
metrics, validation and exports. - Check desktop and narrower viewport
layouts. - Inspect actual WebM/GIF/WebP output where enabled. - Review
the final diff and remove accidental files. - Push the four milestone
commits.

Acceptance: - TypeScript check succeeds. - Frontend tests pass. -
Accessibility/contrast checks pass. - Vite build succeeds. -
`web/static/` matches frontend source. - Relevant `tests/web` checks
pass. - No known critical regressions. - Final branch is pushed and
ready for pull-request review.

------------------------------------------------------------------------

# 10. Git strategy

Repository: `https://github.com/ArnavJakate007/sattsr-thermal-interpolation`

Base: `feat/temporal-super-resolution`

Working branch: `feat/sattsr-frontend-redesign`

The new branch has been created and the GitHub branch was verified at
the same starting commit. The user's terminal showed a clean working
tree and the push command reported that upstream tracking was
configured.

Before work:

``` powershell
git status
git branch -vv
git remote -v
```

Expected current branch:

``` text
feat/sattsr-frontend-redesign
```

If upstream tracking is missing:

``` powershell
git push -u origin feat/sattsr-frontend-redesign
```

After each phase:

``` powershell
git status
git diff --stat
git diff --check
```

Then commit the milestone. Rebuild `web/static/` before committing each
frontend milestone.

Commit messages: 1.
`feat(ui): add midnight design system and workspace shell` 2.
`feat(ui): add comparison and temporal research tools` 3.
`feat(ui): enhance orbital landing experience` 4.
`chore(ui): verify and ship frontend redesign`

Do not force-push. Do not discard uncommitted changes. Do not commit
secrets, local config, raw datasets, caches or model checkpoints.

Final integration: - Push the working branch. - Review the diff. - Open
a PR from `feat/sattsr-frontend-redesign` into
`feat/temporal-super-resolution`. - Merge only after review and
validation.

------------------------------------------------------------------------

# 11. AI tool assignments, model and effort

Use each tool for a distinct job. Do not send the same large task to all
three agents.

## 11.1 Claude AI --- reviewer and planner

Use for: - Reviewing this plan. - Challenging architecture decisions. -
Reviewing Claude Code's audit findings. - Reviewing risky diffs or
scientific semantics. - Refining one implementation prompt at a time.

Recommended model: - **Claude Opus 5.5 --- Medium effort** for
high-level architecture or final critical review. - **Claude Sonnet 5.5
--- High effort** for routine plan/prompt reviews.

Do not ask Claude AI to independently rewrite the same code that Claude
Code is implementing.

## 11.2 Claude Code --- primary implementation agent

Use for: - Repository audit. - React/TypeScript implementation. - CSS
and design-system refactoring. - Unit tests. - Frontend export
changes. - Small, explicitly approved Python export changes. - Build and
regression fixes.

Default model: - **Claude Sonnet 5.5 --- High effort** for the audit and
all four implementation phases.

Use **Claude Opus 5.5 --- Medium effort** only if a genuinely difficult
architecture or correctness issue appears. Do not use Opus for routine
styling or mechanical refactoring.

Keep each prompt limited to one phase. Ask Claude Code to report: -
Files changed. - Commands run. - Tests and build results. - Known
limitations. - Whether the static bundle was regenerated. - Whether the
work stayed within the phase scope.

## 11.3 Antigravity Pro Hydrogen agent --- visual QA and browser work

Use for: - Opening and running the local application. - Browser
preview. - Comparing the implementation with the agreed visual
direction. - Checking responsive layouts. - Checking interactions
manually. - Capturing screenshots and identifying visual defects.

Recommended selection: - **Antigravity Pro Hydrogen agent --- Gemini 4
Hydrogen**, using its normal/default effort setting for visual QA. - Do
not use it as a second simultaneous code-writing agent while Claude Code
is editing the same files.

If Antigravity offers a separate effort selector, use Medium for visual
QA and only increase it for a specific difficult debugging task.

------------------------------------------------------------------------

# 12. Prompt sequence and model selection

Use the following sequence. Do not skip the audit.

## Prompt 0 --- Read-only repository audit

**Tool:** Claude Code\
**Model:** Claude Sonnet 5.5\
**Effort:** High\
**Time target:** 10--15 minutes\
**File changes:** None

``` text
You are auditing the SatTSR repository before a tightly scoped frontend redesign.

Repository branch: feat/sattsr-frontend-redesign
Base branch: feat/temporal-super-resolution

Read docs/FRONTEND_REDESIGN_PLAN_V2.md if present. If it is not present yet, use the plan supplied in this conversation.

Perform a READ-ONLY audit. Do not edit, create, delete, format or regenerate any files. Do not install packages.

Inspect:
1. Frontend routes and entry points.
2. Main dashboard component tree and current CSS/token structure.
3. Existing design primitives and which components use them.
4. Frontend package scripts and lockfile status.
5. Vite build output and static bundle generation.
6. Existing frontend tests, especially accessibility.test.ts and contrast.ts.
7. Existing landing-page tests and reduced-motion handling.
8. Frame player, timeline, field loading/cache and API types.
9. Availability and loading path for model, truth, Farnebäck and variance fields.
10. WebM recorder implementation and where its canvas is drawn.
11. GIF and WebP export generation paths in Python.
12. Tests that check web/static for stale or missing bundle output.
13. Any risks or blockers for the four phases.

Return:
- A concise architecture map with exact file paths.
- Existing features that must be preserved.
- Exact commands for frontend install, test, typecheck and build.
- Exact command(s) for the relevant Python web tests.
- Whether package-lock.json or another lockfile exists.
- A phase-by-phase feasibility assessment against the 12–15-hour budget.
- A list of changes that require Python edits versus frontend-only edits.
- A list of assumptions in the plan that are incorrect or need adjustment.

Do not start implementation. Stop after the audit report.
```

## Prompt 1 --- Phase 1

**Tool:** Claude Code\
**Model:** Claude Sonnet 5.5\
**Effort:** High

Implement only Phase 1. Do not begin signature interactions or the
landing-page 3D work.

## Prompt 2 --- Phase 2

**Tool:** Claude Code\
**Model:** Claude Sonnet 5.5\
**Effort:** High

Implement only the approved core research interactions and provenance
work. Use small, tested changes. Do not start unrelated backend work.

## Prompt 3 --- Phase 3

**Tool:** Claude Code\
**Model:** Claude Sonnet 5.5\
**Effort:** High

Enhance the existing landing page without rebuilding its research
narrative. Start with the static/2.5D version. Add Three.js only if the
time budget permits.

## Prompt 4 --- Phase 4

**Tool:** Claude Code\
**Model:** Claude Sonnet 5.5\
**Effort:** High

Run the complete agreed verification, rebuild the static bundle and fix
critical regressions. Do not add new features during this phase.

## Independent review checkpoints

After the read-only audit: - **Claude AI --- Opus 5.5, Medium:** review
the audit and resolve architecture conflicts before coding.

After Phase 1 and Phase 2: - **Antigravity Pro Hydrogen agent --- Gemini
4 Hydrogen, normal/default effort:** run the application and visually
inspect the workspace and interactions. - **Claude AI --- Sonnet 5.5,
High:** review the changed files and test evidence if a second code
review is needed.

At final delivery: - **Claude AI --- Opus 5.5, Medium:** review the
final diff for scientific correctness, scope creep and missing
provenance. - **Antigravity Pro Hydrogen agent --- Gemini 4 Hydrogen,
normal/default effort:** final browser and responsive QA.

Only one agent should be actively editing the repository at a time.

------------------------------------------------------------------------

# 13. Time and scope control

Target: 12--15 hours.

-   Phase 1: 3--3.5 hours.
-   Phase 2: 4.5--5 hours.
-   Phase 3: 2--2.5 hours.
-   Phase 4: 2.5--3 hours.

If time is running out, cut in this order: 1. Three.js hero; retain the
static/2.5D version. 2. Research receipts. 3. Any non-essential lens
statistics. 4. Any optional advantage-map refinements beyond a correct,
tested basic map.

Do not cut: - Working frame playback. - Correct observed/synthetic
distinction. - Valid holdout checks. - Uncertainty caveat. - Export
provenance safeguards. - Accessibility/contrast tests. - Static bundle
rebuild. - Core regression testing.

A polished, honest MVP is better than a visually ambitious dashboard
with broken research workflows.

------------------------------------------------------------------------

# 14. Definition of done

The redesign is complete when:

-   The dashboard has a coherent Midnight Atmosphere identity.
-   The workspace is calmer, clearer and less crowded.
-   At most four key metrics are visible by default.
-   Existing run selection, frame playback, timeline, overlays, pixel
    inspection, map and analysis features still work.
-   Observed, synthetic, held-out truth, model advantage and baseline
    advantage have distinct visual meanings.
-   The temporal microscope only describes frames that exist in the run.
-   The comparison lens is responsive and does not cause expensive React
    updates on every pointer movement.
-   The advantage map only appears when valid holdout truth and baseline
    data exist.
-   Uncertainty carries the deep-convection calibration caveat.
-   Exported animations either contain frame-correct provenance or are
    disabled.
-   Landing-page content and credits are preserved.
-   Accessibility and contrast tests pass.
-   Frontend tests and production build pass.
-   `web/static/` is rebuilt and committed.
-   Four milestone commits exist on the working branch.
-   The branch is pushed and ready for PR review.

**Final principle:** make SatTSR a place where researchers want to spend
time, without allowing the interface to overstate what the model has
measured, predicted or validated.
