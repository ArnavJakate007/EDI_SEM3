# Design — Marketing Landing Page (disaster-monitoring framing)

**Status:** approved design, ready for planning
**Scope:** `web/frontend` only. No changes to the Python pipeline, models, or data.
**Out of scope (deferred, separate future work):** the "sudden shift" alert module, the
Nepal case-study demo section. Both were raised by the project guide alongside this
landing page; this design covers the landing page only. The user's own instruction:
finish this landing page first, then move to the alert module and Nepal demo as
follow-on work.

---

## 1. Intent and why

The project (`sattsr`) is a research pipeline — temporal super-resolution of
geostationary thermal-IR imagery — currently fronted directly by its data/analysis
dashboard (`web/frontend/src/App.tsx`, a neo-brutalist UI for inspecting runs, errors,
motion fields, confidence). There is no page that explains *why* the project exists
before a visitor lands in the dashboard.

The project's own originating problem statement
(`docs/superpowers/specs/2026-09-04-satellite-temporal-super-resolution-spec.md`, §1)
already names the motivating phenomena: "near-real-time monitoring of fast phenomena:
fire, cyclones, thunderstorms, floods, rapid land change." The disaster-monitoring
framing the guide asked for is not a bolt-on narrative — it's the project's actual
founding problem statement, surfaced for a non-technical audience (evaluators, guide,
demo visitors) instead of buried in a synopsis PDF.

**Why now:** no fixed deadline (confirmed with user). Priority order: this landing
page first, then the alert module and Nepal demo as separate later projects.

**Success:** a visitor who has never seen the dashboard understands, in under a
minute of scrolling, what problem this solves, how it solves it, and can land
in the dashboard with one click. Secondary success: it reads as credible to a
technical evaluator, not as generic AI-startup marketing — hence pulling real
copy from the project's own docs rather than inventing claims.

**Anti-goals (would make this a failure even if it technically ships):**
- Overclaiming. The project's own convention is "never present synthetic as
  observation" and "a denser output cadence is not evidence of better temporal
  reconstruction" (`context.md` §8). The landing page must not imply real-time
  alerting or live disaster response — that doesn't exist yet. Copy says what the
  pipeline actually does (raises effective cadence, flags synthetic frames,
  calibrates uncertainty), not what it might do later.
- Regressing the dashboard. The landing page is a new front door; it must not
  slow down, break, or restyle the existing dashboard.
- A heavy hero that stutters or fails on the first screen anyone sees.

---

## 2. Reference and style direction

Reference: Ponder.AI (screenshots supplied by user) — pure black background, bold
grotesk display type, no neon/gradient glow, thin dotted divider lines, numbered
feature panels with a live visual alongside, a pinned/scroll-scrubbed demo section,
a closing CTA with oversized centered type over a slow ambient background animation,
and a footer with the product wordmark repeated huge in outline type.

Confirmed direction: that look, with the ambient background animation being a 3D
satellite orbiting a globe instead of Ponder's smoke swirl. User explicitly chose the
heavier real 3D (WebGL) globe over a cheaper SVG/CSS version, and okayed building it.

Brand continuity with the existing dashboard: reuse `--font-display: "Space Grotesk"`
(already the dashboard's display font, already a bold grotesk — this is exactly
the Ponder-style type) and the dashboard's existing dark theme tokens (`--bg:
#121212`, `--text: #F5F5F5`) from `web/frontend/src/styles/tokens.css`, rather than
inventing a second unrelated palette. The dashboard's `--model` teal (`#00C2A8`) is
available as a restrained accent (e.g. the orbit line, a hover state) — not a
glow/neon treatment, just a single consistent accent color.

---

## 3. Page structure

One scroll-driven page at a new `/` route. The existing dashboard becomes `/dashboard`.

1. **Hero.** Full viewport. Project name (large, Space Grotesk, white on near-black)
   and a one-line tagline pulled from the README's own framing ("Raises the effective
   cadence of geostationary thermal imagery from 30 min to 15 and 7.5 min"). Behind/
   around the title: a rotating wireframe 3D globe with a satellite orbiting it,
   built in Three.js via `@react-three/fiber` + `@react-three/drei`. Subtle, slow,
   ambient — not spinning fast, not interactive-required. A small scroll-cue at the
   bottom (chevron or "scroll" label, matches Ponder's restraint).

2. **Problem.** Scroll-reveal text panel (fade/slide in on scroll, via Framer Motion).
   Headline + body, drawn from the project's real problem statement and `context.md`:

   > **A lot can happen in 30 minutes.**
   > Geostationary satellites image a given region only every 30 minutes. Fire,
   > cyclones, thunderstorms, floods, and fast land change — the kind that have hit
   > Nepal and Assam in recent years — move faster than that gap. By the time the
   > next real image arrives, the window to see what's unfolding has already closed.

3. **Solution.** Same reveal treatment, immediately after.

   > **We fill the gap — honestly.**
   > sattsr synthesizes the frames between two real satellite observations, raising
   > effective cadence from 30 minutes to 15 or 7.5. Every synthetic frame is
   > explicitly flagged as synthetic — never presented as a real observation — and
   > carries a calibrated per-pixel confidence score, so what you're looking at is
   > always honest about what it is.

   Optional small diagram: two real frames with a synthetic one interpolated
   between them, labelled `synthetic=1`, echoing the README's own "00:00 and 00:20
   in, 00:10 out" framing. Nice-to-have, not blocking — builder's call whether it
   fits the pacing once built.

4. **Features.** Ponder-style numbered panels (01, 02, 03, 04), label left / heading
   + description / visual right, alternating sides. User said real feature copy
   comes later; ship with provisional copy drawn from facts that are already true
   of the project (`context.md` §1, §3), clearly swappable later:

   - **01 — Denser monitoring, same satellite.** No new sensor required: cadence
     goes from 30 → 15 → 7.5 minutes using only the two real frames already being
     captured.
   - **02 — Nothing fake passes as real.** Every synthetic frame carries a
     `synthetic` flag enforced at the file-writer level — there is no code path
     that can emit an unmarked synthetic frame.
   - **03 — Confidence you can check.** A per-pixel uncertainty estimate ships
     alongside every synthetic frame, calibrated to 0.125 K error against 59M+
     held-out pixels.
   - **04 — Validated against real wind data.** Interpolated frames are checked
     against NOAA's independently derived motion winds, not just image-similarity
     metrics.

   These map loosely to the dashboard's own tabs (Error / Motion / Confidence), so
   the small "visual" alongside each panel can be a simplified, static restyling of
   what that dashboard tab already shows — not new data work.

5. **CTA.** Closing section: oversized centered line over a slow ambient starfield/
   particle background (the same register as Ponder's smoke swirl, re-skinned
   space-themed — can reuse the hero's Three.js scene at a cheaper fidelity, or a
   lighter particle field; builder's call). One button: **"Enter the dashboard"**,
   routes to `/dashboard`.

6. **Footer.** Minimal: the project name repeated large in outline type (Ponder's
   wordmark-as-graphic trick), plus links to the GitHub repo and docs. No
   newsletter/social-icon block — this isn't a product with socials.

---

## 4. Technical decisions (made by the builder/assistant, stated here)

The frontend currently has no router and no animation library. These are additions:

- **Routing:** add `react-router-dom`. Two routes: `/` (new landing page) and
  `/dashboard` (today's `App.tsx` content, unchanged). This is the smallest change
  that gives the CTA a real, linkable destination.
- **Scroll reveals:** `framer-motion` (now published as `motion`) for the
  problem/solution/feature panel enter animations. It's the standard choice for
  React, small enough, and plays well with `prefers-reduced-motion`.
- **3D hero:** `three`, `@react-three/fiber`, `@react-three/drei`. Confirmed by
  user — full WebGL globe + orbiting satellite, not a CSS/SVG stand-in.
- **Code-splitting:** the landing route lazy-loads the Three.js scene
  (`React.lazy`/dynamic import) so `/dashboard` never pays for Three.js, and the
  landing page's first paint (title text) doesn't wait on the WebGL scene.
- **Accessibility/perf:** respect `prefers-reduced-motion` (skip/simplify scroll
  animation and orbit motion); the 3D scene should degrade to a static image or
  pause rendering if WebGL isn't available or the tab is backgrounded.
- **Styling:** plain CSS using the existing token file's dark-mode variables, not a
  new design-token system. A new stylesheet for landing-only layout (hero/sections/
  footer), importing `tokens.css`.

## 5. What's left to the builder (implementation plan)

- Exact pixel-level layout/spacing per section, responsive behavior at mobile
  widths (Ponder's reference is desktop-first; mobile needs its own pass — stack
  the alternating feature panels, shrink/simplify the hero globe or swap it for a
  static rendered frame below a width threshold).
- The look of the globe itself (wireframe density, whether continents are drawn,
  orbit path visualization) — kept simple and abstract, not a literal textured
  Earth, to match the minimal reference.
- Final wording polish on all copy above (content is accurate but not yet copy-
  edited for rhythm).
- Whether the problem/solution diagram (§3.3) ships in v1 or is a fast-follow.
- Test coverage: this is new frontend code under `web/frontend`, which has an
  existing Vitest suite (`npm test`) and a rule that `tests/web` fails on a stale
  built bundle — new components need tests consistent with the existing suite's
  conventions, and `npm run build` must be re-run and committed.
