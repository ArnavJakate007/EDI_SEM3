# Marketing Landing Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a scroll-driven marketing landing page at `/` for the sattsr frontend (hero → problem → solution → features → CTA → footer), moving the existing dashboard to `/dashboard` behind a single "Enter the dashboard" button.

**Architecture:** Client-side routing via `react-router-dom`'s `HashRouter` (not `BrowserRouter` — see Global Constraints) splits `Landing` (new) from `App` (existing, unchanged). The landing page is built as small presentational section components composed in `Landing.tsx`, driven by a single copy-data module (`components/landing/content.ts`) so the provisional feature copy is swappable without touching component code. The hero's 3D globe is isolated in its own module and lazy-loaded behind a WebGL/reduced-motion capability check with an error boundary, so Three.js never loads for `/dashboard` and never crashes the page if it fails to load.

**Tech Stack:** React 19 + TypeScript (existing), Vite 8 (existing), Vitest + Testing Library (existing). New: `react-router-dom` (routing), `framer-motion` (scroll reveals), `three` + `@react-three/fiber` + `@react-three/drei` (hero globe).

**Spec:** `docs/superpowers/specs/2026-11-06-landing-page-design.md`

## Global Constraints

- All new frontend code lives under `web/frontend/src/`; no changes to the Python package (`src/sattsr/`) or `web/app.py`.
- **Use `HashRouter`, not `BrowserRouter`.** `web/app.py:416` mounts `StaticFiles(directory=static_root, html=True)` with no SPA-fallback route — a hard GET to `/dashboard` would 404 under `BrowserRouter`. `HashRouter` keeps every server-side request at `/`, so this ships with zero backend changes and zero risk to `tests/web/test_app.py`.
- Reuse `web/frontend/src/styles/tokens.css`'s existing dark-mode values (`--bg: #121212`, `--text: #F5F5F5`, etc.) and the already-self-hosted `Space Grotesk` font (`@fontsource/space-grotesk`, imported in `main.tsx`). Do not add a font CDN link or a second color system.
- Respect `prefers-reduced-motion`: no scroll-triggered motion or orbiting animation when it's set.
- `/dashboard` must not import `three`, `@react-three/fiber`, or `@react-three/drei` — those are code-split behind a dynamic `import()` reachable only from the landing route.
- After the last task, `npm run build` must be re-run and the resulting `web/static/` output committed (`tests/web` fails on a stale bundle per `README.md`).
- Features section content is explicitly provisional (user will supply final copy later) — keep it isolated in `content.ts` so replacing it later touches no component code.

## Review Focus

- **`prefers-reduced-motion` is set.** A reasonable person with motion sensitivity expects no orbiting globe and no scroll-triggered slide/fade. Covered in Task 2 (`shouldShowGlobe`) and Task 3 (`StorySection` reduced-motion branch).
- **No WebGL (old browser, disabled GPU, or a test/headless environment).** A reasonable person expects the hero to still show the title and tagline, not a blank area or a thrown error. Covered in Task 2 (`hasWebGL` fallback to `HeroStatic`).
- **The lazy-loaded globe chunk fails to load** (flaky network, ad-blocker, offline demo). A reasonable person expects the hero text to still be readable, not a blank white screen from an uncaught `import()` rejection. Covered in Task 2 (error boundary around the lazy `Globe`).
- **A visitor bookmarks or hard-refreshes `/dashboard`.** A reasonable person expects their bookmark to keep working. Covered by the `HashRouter` decision above (Global Constraints) and reconfirmed in Task 6 by running the existing `tests/web` suite unmodified.
- **A visitor who set the dashboard's theme toggle to "light" visits the landing page and returns to the dashboard.** A reasonable person expects their explicit preference to survive a detour through an intentionally-always-dark marketing page. Covered in Task 5 (`useForceDarkTheme` save/restore).

---

## File Structure

```
web/frontend/src/
  AppRoutes.tsx                 # <Routes>: "/" -> Landing, "/dashboard" -> App
  Landing.tsx                   # composes the section components below
  components/landing/
    content.ts                  # all landing copy as typed data
    Hero.tsx                    # title + tagline + lazy globe/static fallback
    HeroStatic.tsx               # no-motion / no-WebGL hero background
    Globe.tsx                   # the Three.js scene (lazy-loaded only)
    StorySection.tsx            # scroll-reveal headline+body (Problem, Solution)
    FeaturePanel.tsx            # one numbered feature row
    Features.tsx                # maps content.FEATURES -> FeaturePanel list
    Cta.tsx                     # closing headline + "Enter the dashboard" link
    LandingFooter.tsx            # outline wordmark + repo/docs links
  lib/
    webgl.ts                    # hasWebGL(), shouldShowGlobe()
  hooks/
    useMediaQuery.ts             # + usePrefersReducedMotion (append)
    useForceDarkTheme.ts         # force dark theme while mounted, restore on unmount
  styles/
    landing.css                 # landing-only layout, imported in main.tsx
```

Modified: `main.tsx` (mount `AppRoutes` instead of `App`; import `landing.css`), `package.json` (new deps).

---

### Task 1: Routing split + copy data + minimal Landing stub

**Files:**
- Create: `web/frontend/src/AppRoutes.tsx`
- Create: `web/frontend/src/Landing.tsx`
- Create: `web/frontend/src/components/landing/content.ts`
- Create: `web/frontend/src/AppRoutes.test.tsx`
- Modify: `web/frontend/src/main.tsx`
- Modify: `web/frontend/package.json`

**Interfaces:**
- Produces: `content.ts` exports `HERO_TITLE: string`, `HERO_TAGLINE: string`, `PROBLEM: StoryCopy`, `SOLUTION: StoryCopy`, `FEATURES: FeatureCopy[]`, `CTA_HEADLINE: string`, `CTA_BUTTON_LABEL: string`, where `interface StoryCopy { eyebrow: string; headline: string; body: string }` and `interface FeatureCopy { number: string; heading: string; body: string }`.
- Produces: `AppRoutes.tsx` exports `function AppRoutes(): JSX.Element` (just the `<Routes>` block, no router wrapper — the wrapper is `main.tsx`'s job, so tests can wrap it in `MemoryRouter`).
- Produces: `Landing.tsx` exports `function Landing(): JSX.Element` (stub in this task: renders `HERO_TITLE` as an `<h1>` and `HERO_TAGLINE` as a `<p>` only; later tasks add sections to its JSX, not its interface).

- [ ] **Step 1: Add `react-router-dom` to `web/frontend/package.json` dependencies and run `npm install` in `web/frontend/`**

- [ ] **Step 2: Create `content.ts` with the exact copy from the design doc §3**

```ts
export const HERO_TITLE = "sattsr";
export const HERO_TAGLINE =
  "Raises the effective cadence of geostationary thermal imagery from 30 minutes to 15 and 7.5.";

export const PROBLEM: StoryCopy = {
  eyebrow: "The problem",
  headline: "A lot can happen in 30 minutes.",
  body:
    "Geostationary satellites image a given region only every 30 minutes. Fire, " +
    "cyclones, thunderstorms, floods, and fast land change — the kind that have hit " +
    "Nepal and Assam in recent years — move faster than that gap. By the time the " +
    "next real image arrives, the window to see what's unfolding has already closed.",
};

export const SOLUTION: StoryCopy = {
  eyebrow: "The solution",
  headline: "We fill the gap — honestly.",
  body:
    "sattsr synthesizes the frames between two real satellite observations, raising " +
    "effective cadence from 30 minutes to 15 or 7.5. Every synthetic frame is " +
    "explicitly flagged as synthetic — never presented as a real observation — and " +
    "carries a calibrated per-pixel confidence score, so what you're looking at is " +
    "always honest about what it is.",
};

export const FEATURES: FeatureCopy[] = [
  { number: "01", heading: "Denser monitoring, same satellite.",
    body: "No new sensor required: cadence goes from 30 → 15 → 7.5 minutes using only the two real frames already being captured." },
  { number: "02", heading: "Nothing fake passes as real.",
    body: "Every synthetic frame carries a `synthetic` flag enforced at the file-writer level — there is no code path that can emit an unmarked synthetic frame." },
  { number: "03", heading: "Confidence you can check.",
    body: "A per-pixel uncertainty estimate ships alongside every synthetic frame, calibrated to 0.125 K error against 59M+ held-out pixels." },
  { number: "04", heading: "Validated against real wind data.",
    body: "Interpolated frames are checked against NOAA's independently derived motion winds, not just image-similarity metrics." },
];

export const CTA_HEADLINE = "See it in motion.";
export const CTA_BUTTON_LABEL = "Enter the dashboard";
```

(Note in-file, as a comment, that `FEATURES` is provisional and intended to be replaced wholesale.)

- [ ] **Step 3: Write `AppRoutes.test.tsx`'s failing tests**

```tsx
import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { AppRoutes } from "./AppRoutes";
import { HERO_TITLE } from "./components/landing/content";

test("root path renders the landing page", () => {
  render(<MemoryRouter initialEntries={["/"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeInTheDocument();
});

test("/dashboard renders the existing dashboard", () => {
  render(<MemoryRouter initialEntries={["/dashboard"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByText(/Loading runs|No runs found|Loading run/)).toBeInTheDocument();
});
```

- [ ] **Step 4: Run `npm test` in `web/frontend/` and confirm both new tests fail** (modules don't exist yet)

- [ ] **Step 5: Implement `Landing.tsx` and `AppRoutes.tsx`**

`Landing()` renders `<main className="landing"><h1>{HERO_TITLE}</h1><p>{HERO_TAGLINE}</p></main>`.
`AppRoutes()` renders `<Routes><Route path="/" element={<Landing />} /><Route path="/dashboard" element={<App />} /></Routes>` (import `App` from `./App`).

- [ ] **Step 6: Modify `main.tsx`** to import `HashRouter` from `react-router-dom`, import `AppRoutes` instead of `App`, and render `<HashRouter><AppRoutes /></HashRouter>` in place of `<App />`.

- [ ] **Step 7: Run `npm test` and confirm both tests pass**

- [ ] **Step 8: Commit**

```bash
git add web/frontend/package.json web/frontend/package-lock.json \
  web/frontend/src/main.tsx web/frontend/src/AppRoutes.tsx web/frontend/src/AppRoutes.test.tsx \
  web/frontend/src/Landing.tsx web/frontend/src/components/landing/content.ts
git commit -m "feat(web): split landing page from dashboard via HashRouter"
```

---

### Task 2: Hero with lazy 3D globe, WebGL/reduced-motion fallback, error boundary

**Files:**
- Create: `web/frontend/src/lib/webgl.ts`
- Create: `web/frontend/src/lib/webgl.test.ts`
- Create: `web/frontend/src/components/landing/Globe.tsx`
- Create: `web/frontend/src/components/landing/HeroStatic.tsx`
- Create: `web/frontend/src/components/landing/Hero.tsx`
- Create: `web/frontend/src/components/landing/Hero.test.tsx`
- Modify: `web/frontend/src/hooks/useMediaQuery.ts`
- Modify: `web/frontend/src/Landing.tsx` (use `<Hero>` instead of inline `h1`/`p`)
- Modify: `web/frontend/package.json`

**Interfaces:**
- Consumes: `HERO_TITLE`, `HERO_TAGLINE` from `./components/landing/content` (Task 1).
- Produces: `webgl.ts` exports `function hasWebGL(): boolean` and `function shouldShowGlobe(webgl: boolean, reducedMotion: boolean): boolean`.
- Produces: `useMediaQuery.ts` exports (in addition to existing) `function usePrefersReducedMotion(): boolean`.
- Produces: `Hero.tsx` exports `function Hero(): JSX.Element` — later tasks (3+) do not depend on anything from inside `Hero`.
- Produces: `Globe.tsx` default-exports a React component with no props (`export default function Globe(): JSX.Element`), imported only via `React.lazy(() => import("./Globe"))`.

- [ ] **Step 1: Add `three`, `@react-three/fiber`, `@react-three/drei` to dependencies and `@types/three` to devDependencies in `package.json`; `npm install`**

- [ ] **Step 2: Write failing tests for `webgl.ts`**

```ts
import { hasWebGL, shouldShowGlobe } from "./webgl";

test("shouldShowGlobe is true only with webgl and without reduced motion", () => {
  expect(shouldShowGlobe(true, false)).toBe(true);
  expect(shouldShowGlobe(false, false)).toBe(false);
  expect(shouldShowGlobe(true, true)).toBe(false);
});

test("hasWebGL returns false when canvas getContext yields nothing (e.g. jsdom)", () => {
  expect(hasWebGL()).toBe(false);
});
```

- [ ] **Step 3: Run `npm test`, confirm failure** (module not defined)

- [ ] **Step 4: Implement `webgl.ts`**

`hasWebGL()` creates a detached `document.createElement("canvas")` and returns `Boolean(canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))`, wrapped in try/catch returning `false` on throw. `shouldShowGlobe` is a one-line `return webgl && !reducedMotion;`.

- [ ] **Step 5: Run `npm test`, confirm `webgl.test.ts` passes**

- [ ] **Step 6: Append `usePrefersReducedMotion` to `useMediaQuery.ts`**

```ts
export function usePrefersReducedMotion(): boolean {
  return useMediaQuery("(prefers-reduced-motion: reduce)");
}
```

- [ ] **Step 7: Implement `HeroStatic.tsx`** — a prop-less presentational component rendering a static CSS gradient/starfield `<div className="hero-static" aria-hidden="true" />` (no animation, no canvas). This is the fallback for no-WebGL, reduced-motion, and lazy-load-failure cases.

- [ ] **Step 8: Implement `Globe.tsx`** — an `@react-three/fiber` `<Canvas>` containing a wireframe sphere (`<mesh><sphereGeometry /><meshBasicMaterial wireframe /></mesh>`) that slowly rotates via `useFrame`, plus a small sphere ("satellite") whose position is driven by `Math.sin`/`Math.cos` of elapsed time around the globe, using `@react-three/drei`'s `<OrbitControls enableZoom={false} enablePan={false} autoRotate />` or an equivalent manual rotation — exact visual treatment (wireframe density, color, orbit radius) is left to the implementer per the design doc. No props, no exported types other than the default export.

- [ ] **Step 9: Write failing tests for `Hero.test.tsx`**

```tsx
import { render, screen } from "@testing-library/react";
import { Hero } from "./Hero";
import { HERO_TITLE, HERO_TAGLINE } from "./content";

test("renders the title and tagline", () => {
  render(<Hero />);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeInTheDocument();
  expect(screen.getByText(HERO_TAGLINE)).toBeInTheDocument();
});

test("falls back to the static background when WebGL is unavailable (true in jsdom)", () => {
  render(<Hero />);
  expect(document.querySelector(".hero-static")).not.toBeNull();
});
```

- [ ] **Step 10: Run `npm test`, confirm `Hero.test.tsx` fails** (`Hero` not defined)

- [ ] **Step 11: Implement `Hero.tsx`**

Computes `const showGlobe = shouldShowGlobe(hasWebGL(), usePrefersReducedMotion());`. When `showGlobe` is true, renders `React.lazy(() => import("./Globe"))` inside both a `<Suspense fallback={<HeroStatic />}>` and a small class-based `ErrorBoundary` (define inline in this file — React has no built-in one) whose fallback on catch is also `<HeroStatic />`. When `showGlobe` is false, renders `<HeroStatic />` directly (no `Globe` import at all, so the chunk is never fetched). Title/tagline markup sits in front of/above the background, from `content.ts`.

- [ ] **Step 12: Run `npm test`, confirm `Hero.test.tsx` passes** (jsdom has no WebGL, so `showGlobe` is false and `.hero-static` renders — no mocking needed)

- [ ] **Step 13: Modify `Landing.tsx`** to render `<Hero />` in place of the inline `h1`/`p` stub from Task 1.

- [ ] **Step 14: Run the full `npm test` suite, confirm everything still passes** (including `AppRoutes.test.tsx`'s landing-heading assertion, which still finds `HERO_TITLE` inside `Hero`)

- [ ] **Step 15: Commit**

```bash
git add web/frontend/package.json web/frontend/package-lock.json web/frontend/src/lib/webgl.ts \
  web/frontend/src/lib/webgl.test.ts web/frontend/src/hooks/useMediaQuery.ts \
  web/frontend/src/components/landing/Globe.tsx web/frontend/src/components/landing/HeroStatic.tsx \
  web/frontend/src/components/landing/Hero.tsx web/frontend/src/components/landing/Hero.test.tsx \
  web/frontend/src/Landing.tsx
git commit -m "feat(web): hero section with lazy 3D globe and safe fallbacks"
```

---

### Task 3: Problem and Solution scroll-reveal sections

**Files:**
- Create: `web/frontend/src/components/landing/StorySection.tsx`
- Create: `web/frontend/src/components/landing/StorySection.test.tsx`
- Modify: `web/frontend/src/Landing.tsx`
- Modify: `web/frontend/package.json`

**Interfaces:**
- Consumes: `PROBLEM`, `SOLUTION` (`StoryCopy`) from `./content` (Task 1); `usePrefersReducedMotion` from `../../hooks/useMediaQuery` (Task 2).
- Produces: `StorySection.tsx` exports `function StorySection({ copy }: { copy: StoryCopy }): JSX.Element`.

- [ ] **Step 1: Add `framer-motion` to dependencies; `npm install`**

- [ ] **Step 2: Write failing tests for `StorySection.test.tsx`**

```tsx
import { render, screen } from "@testing-library/react";
import { StorySection } from "./StorySection";
import { PROBLEM } from "./content";

test("renders eyebrow, headline and body", () => {
  render(<StorySection copy={PROBLEM} />);
  expect(screen.getByText(PROBLEM.eyebrow)).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: PROBLEM.headline })).toBeInTheDocument();
  expect(screen.getByText(PROBLEM.body)).toBeInTheDocument();
});

test("renders immediately visible (no animated-in opacity) when reduced motion is set", () => {
  const original = window.matchMedia;
  window.matchMedia = (q: string) =>
    ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }) as MediaQueryList;
  render(<StorySection copy={PROBLEM} />);
  const section = screen.getByRole("heading", { name: PROBLEM.headline }).closest("section");
  expect(section?.getAttribute("style") ?? "").not.toContain("opacity: 0");
  window.matchMedia = original;
});
```

- [ ] **Step 3: Run `npm test`, confirm failure**

- [ ] **Step 4: Implement `StorySection.tsx`**

Uses `motion.section` from `framer-motion`. Reads `const reducedMotion = usePrefersReducedMotion();`. Passes `initial={reducedMotion ? false : { opacity: 0, y: 24 }}`, `whileInView={{ opacity: 1, y: 0 }}`, `viewport={{ once: true, amount: 0.4 }}`. Renders `copy.eyebrow` (a `<p className="label">`, matching the existing `.label` convention from `app.css`), `copy.headline` as `<h2>`, `copy.body` as `<p>`.

- [ ] **Step 5: Run `npm test`, confirm `StorySection.test.tsx` passes**

- [ ] **Step 6: Modify `Landing.tsx`** to render `<StorySection copy={PROBLEM} />` then `<StorySection copy={SOLUTION} />` after `<Hero />`.

- [ ] **Step 7: Run full `npm test`, confirm no regressions**

- [ ] **Step 8: Commit**

```bash
git add web/frontend/package.json web/frontend/package-lock.json \
  web/frontend/src/components/landing/StorySection.tsx web/frontend/src/components/landing/StorySection.test.tsx \
  web/frontend/src/Landing.tsx
git commit -m "feat(web): problem/solution scroll-reveal sections"
```

---

### Task 4: Features section

**Files:**
- Create: `web/frontend/src/components/landing/FeaturePanel.tsx`
- Create: `web/frontend/src/components/landing/Features.tsx`
- Create: `web/frontend/src/components/landing/Features.test.tsx`
- Modify: `web/frontend/src/Landing.tsx`

**Interfaces:**
- Consumes: `FEATURES` (`FeatureCopy[]`) from `./content` (Task 1).
- Produces: `FeaturePanel.tsx` exports `function FeaturePanel({ feature, align }: { feature: FeatureCopy; align: "left" | "right" }): JSX.Element`.
- Produces: `Features.tsx` exports `function Features(): JSX.Element`.

- [ ] **Step 1: Write failing tests for `Features.test.tsx`**

```tsx
import { render, screen } from "@testing-library/react";
import { Features } from "./Features";
import { FEATURES } from "./content";

test("renders every feature heading and number", () => {
  render(<Features />);
  for (const f of FEATURES) {
    expect(screen.getByRole("heading", { name: f.heading })).toBeInTheDocument();
    expect(screen.getByText(f.number)).toBeInTheDocument();
  }
});

test("alternates alignment by index", () => {
  render(<Features />);
  const panels = document.querySelectorAll(".feature-panel");
  expect(panels[0]?.className).toContain("feature-panel--left");
  expect(panels[1]?.className).toContain("feature-panel--right");
});
```

- [ ] **Step 2: Run `npm test`, confirm failure**

- [ ] **Step 3: Implement `FeaturePanel.tsx` and `Features.tsx`**

`FeaturePanel` renders a `<div className={`feature-panel feature-panel--${align}`}>` with the number, an `<h3>{feature.heading}</h3>`, and `<p>{feature.body}</p>`. `Features` maps `FEATURES` with `align={index % 2 === 0 ? "left" : "right"}` and wraps the list in a `<section aria-label="Features">`.

- [ ] **Step 4: Run `npm test`, confirm `Features.test.tsx` passes**

- [ ] **Step 5: Modify `Landing.tsx`** to render `<Features />` after the two `StorySection`s.

- [ ] **Step 6: Run full `npm test`, confirm no regressions**

- [ ] **Step 7: Commit**

```bash
git add web/frontend/src/components/landing/FeaturePanel.tsx web/frontend/src/components/landing/Features.tsx \
  web/frontend/src/components/landing/Features.test.tsx web/frontend/src/Landing.tsx
git commit -m "feat(web): numbered features section"
```

---

### Task 5: CTA, footer, force-dark theme, full assembly

**Files:**
- Create: `web/frontend/src/components/landing/Cta.tsx`
- Create: `web/frontend/src/components/landing/Cta.test.tsx`
- Create: `web/frontend/src/components/landing/LandingFooter.tsx`
- Create: `web/frontend/src/components/landing/LandingFooter.test.tsx`
- Create: `web/frontend/src/hooks/useForceDarkTheme.ts`
- Create: `web/frontend/src/hooks/useForceDarkTheme.test.ts`
- Create: `web/frontend/src/styles/landing.css`
- Modify: `web/frontend/src/Landing.tsx`
- Modify: `web/frontend/src/main.tsx`

**Interfaces:**
- Consumes: `CTA_HEADLINE`, `CTA_BUTTON_LABEL` from `./content` (Task 1); `Link` from `react-router-dom`.
- Produces: `useForceDarkTheme.ts` exports `function useForceDarkTheme(): void` (side-effect only hook, no return value used).

- [ ] **Step 1: Write failing tests for `useForceDarkTheme.test.ts`**

```ts
import { renderHook } from "@testing-library/react";
import { useForceDarkTheme } from "./useForceDarkTheme";

test("sets data-theme to dark on mount and restores the prior value on unmount", () => {
  document.documentElement.dataset.theme = "light";
  const { unmount } = renderHook(() => useForceDarkTheme());
  expect(document.documentElement.dataset.theme).toBe("dark");
  unmount();
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("restores to no attribute when there was none before", () => {
  delete document.documentElement.dataset.theme;
  const { unmount } = renderHook(() => useForceDarkTheme());
  unmount();
  expect(document.documentElement.dataset.theme).toBeUndefined();
});
```

- [ ] **Step 2: Run `npm test`, confirm failure**

- [ ] **Step 3: Implement `useForceDarkTheme.ts`**

`useEffect` captures `const prior = document.documentElement.dataset.theme;` on mount, sets `document.documentElement.dataset.theme = "dark"`, and returns a cleanup that restores `prior` with `delete` if it was `undefined`, else re-assigns it.

- [ ] **Step 4: Run `npm test`, confirm it passes**

- [ ] **Step 5: Write failing tests for `Cta.test.tsx` and `LandingFooter.test.tsx`**

```tsx
// Cta.test.tsx
import { MemoryRouter } from "react-router-dom";
import { render, screen } from "@testing-library/react";
import { Cta } from "./Cta";
import { CTA_HEADLINE, CTA_BUTTON_LABEL } from "./content";

test("renders the closing headline and a link to /dashboard", () => {
  render(<MemoryRouter><Cta /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: CTA_HEADLINE })).toBeInTheDocument();
  const link = screen.getByRole("link", { name: CTA_BUTTON_LABEL });
  expect(link.getAttribute("href")).toBe("/dashboard");
});
```

```tsx
// LandingFooter.test.tsx
import { render, screen } from "@testing-library/react";
import { LandingFooter } from "./LandingFooter";
import { HERO_TITLE } from "./content";

test("renders the outline wordmark and the repo link", () => {
  render(<LandingFooter />);
  expect(screen.getByText(HERO_TITLE.toUpperCase())).toBeInTheDocument();
  const repoLink = screen.getByRole("link", { name: /github/i });
  expect(repoLink.getAttribute("href")).toBe("https://github.com/ArnavJakate007/EDI_SEM3");
});
```

- [ ] **Step 6: Run `npm test`, confirm both fail**

- [ ] **Step 7: Implement `Cta.tsx`**

Renders a `<section className="cta">` with `<h2>{CTA_HEADLINE}</h2>` and `<Link to="/dashboard" className="cta__button">{CTA_BUTTON_LABEL}</Link>`. Reuses `HeroStatic` (Task 2) as the ambient background rather than a second Three.js instance (keeps one WebGL context per page).

- [ ] **Step 8: Implement `LandingFooter.tsx`**

Renders the outline wordmark `<p className="landing-footer__wordmark">{HERO_TITLE.toUpperCase()}</p>` plus a `<nav>` with a link to `https://github.com/ArnavJakate007/EDI_SEM3` (text containing "GitHub") and a link to `/docs` or similar for project docs — exact secondary links are the implementer's call per the design doc.

- [ ] **Step 9: Run `npm test`, confirm both pass**

- [ ] **Step 10: Write `landing.css`** scoped under a `.landing` root class, using only `var(--bg)`, `var(--text)`, `var(--text-muted)`, `var(--font-display)`, `var(--font-body)`, `var(--space-*)` tokens from `tokens.css` — no new color literals except the single teal accent `var(--model)` already defined there.

- [ ] **Step 11: Modify `Landing.tsx`**: call `useForceDarkTheme()` at the top of the component; wrap all sections in `<div className="landing">`; render `<Features />`, `<Cta />`, `<LandingFooter />` in order after the two `StorySection`s (completing the section order from the design doc: Hero, Problem, Solution, Features, CTA, Footer).

- [ ] **Step 12: Modify `main.tsx`** to add `import "./styles/landing.css";` alongside the existing stylesheet imports.

- [ ] **Step 13: Run full `npm test`, confirm everything passes**

- [ ] **Step 14: Commit**

```bash
git add web/frontend/src/components/landing/Cta.tsx web/frontend/src/components/landing/Cta.test.tsx \
  web/frontend/src/components/landing/LandingFooter.tsx web/frontend/src/components/landing/LandingFooter.test.tsx \
  web/frontend/src/hooks/useForceDarkTheme.ts web/frontend/src/hooks/useForceDarkTheme.test.ts \
  web/frontend/src/styles/landing.css web/frontend/src/Landing.tsx web/frontend/src/main.tsx
git commit -m "feat(web): CTA, footer, forced dark theme, full landing assembly"
```

---

### Task 6: Rebuild bundle and verify no regression

**Files:**
- Modify: `web/static/*` (rebuilt output, committed as-is)

- [ ] **Step 1: Run `npm run build` in `web/frontend/`** (type-checks, then bundles into `../static`)

- [ ] **Step 2: Run `npm test` in `web/frontend/` once more** to confirm the build didn't surface a type error the test run missed

- [ ] **Step 3: Run `pytest tests/web -q`** from the repo root to confirm the backend's static-serving tests still pass unmodified — in particular `test_dashboard_is_served_at_the_root` and `test_every_static_asset_exists`

Expected: all pass, with no edits to `tests/web/test_app.py` or `web/app.py`.

- [ ] **Step 4: Run the full suite once more** (`.venv/Scripts/python.exe -m pytest` per `context.md` §8) to confirm nothing elsewhere regressed.

- [ ] **Step 5: Commit the rebuilt bundle**

```bash
git add web/static
git commit -m "chore(web): rebuild static bundle for landing page"
```

---

## Self-Review

**Spec coverage:** Hero (Task 2), Problem/Solution (Task 3), Features (Task 4), CTA/Footer (Task 5), routing split and brand-continuity tokens (Task 1/5), lazy-loading and reduced-motion/WebGL constraints (Task 2), rebuild-and-commit requirement (Task 6). Nepal demo and alert module are out of scope per the spec itself. No gaps found.

**Step scan:** steps carry exact test code or an exact signature plus the one non-derivable decision (e.g. which Three.js primitives make up the globe); no step is left as "TBD" or "add validation."

**Type consistency:** `StoryCopy` and `FeatureCopy` are defined once in Task 1 and only ever consumed, never redefined, by Tasks 2–5. `Hero`, `StorySection`, `Features`, `Cta`, `LandingFooter` are all named exports consistently referenced by that exact name in `Landing.tsx`'s modifications across tasks.

**Review Focus:** all five items above map to a concrete test in a concrete task (listed next to each).

**Proportion:** six tasks for a six-section page with one new piece of non-trivial logic (the WebGL/reduced-motion/error-boundary fallback chain in Task 2); code blocks are signatures and test bodies, not full component implementations, except where the spec's exact copy had to be pinned verbatim (Task 1) or where a body is genuinely not derivable from a signature (the `Globe.tsx` scene).
