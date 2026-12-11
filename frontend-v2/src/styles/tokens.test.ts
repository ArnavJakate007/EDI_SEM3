import { describe, expect, it } from "vitest";
import { BREAKPOINTS, PHONE_QUERY } from "./breakpoints";

// Raw stylesheet text, read at build time (no extra dependency).
const css = import.meta.glob("./*.css", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const sheet = (name: string) => css[`./${name}.css`] ?? "";

const declared = (text: string) => new Set([...text.matchAll(/(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
const rootBlock = (text: string) => /:root\s*\{([\s\S]*?)\n\}/.exec(text)?.[1] ?? "";

describe("design tokens", () => {
  it("tokens.css is additive: it never redefines a token the Console or Research already owns", () => {
    const mine = declared(rootBlock(sheet("tokens")));
    const owned = new Set([...declared(rootBlock(sheet("app"))), ...declared(rootBlock(sheet("research")))]);
    expect(mine.size).toBeGreaterThan(40);
    expect([...mine].filter((t) => owned.has(t))).toEqual([]);
  });

  it("the shared scientific colours keep their single source of truth in app.css", () => {
    const app = rootBlock(sheet("app"));
    for (const t of ["--obs", "--syn", "--truth"]) expect(app).toContain(t);
    expect(rootBlock(sheet("tokens"))).not.toMatch(/--(obs|syn|truth)\s*:/);
  });

  it("ion blue (interface state) is a different hue family from observed cyan", () => {
    const hue = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      return ((h * 60) + 360) % 360;
    };
    const tok = rootBlock(sheet("tokens"));
    const ion = /--ion:\s*(#[0-9a-f]{6})/i.exec(tok)![1];
    const obs = /--obs:\s*(#[0-9a-f]{6})/i.exec(rootBlock(sheet("app")))![1];
    expect(Math.abs(hue(ion) - hue(obs))).toBeGreaterThan(20);
  });

  it("breakpoints in TypeScript match the media queries the landing stylesheet uses", () => {
    const landing = sheet("landing");
    expect(PHONE_QUERY).toBe(`(max-width: ${BREAKPOINTS.phone}px)`);
    for (const px of [BREAKPOINTS.phone, BREAKPOINTS.tablet, BREAKPOINTS.cinema]) expect(landing).toContain(`${px}px`);
    expect(landing).toContain(`${BREAKPOINTS.wide - 1}px`);
  });
});

describe("landing readability", () => {
  it("no landing text is set below 11px, and below 12px only for the uppercase demo pill", () => {
    const small: string[] = [];
    for (const m of sheet("landing").matchAll(/font(?:-size)?:\s*(?:[0-9]{3}\s+)?(\d+(?:\.\d+)?)px/g)) {
      if (Number(m[1]) < 12) small.push(m[0]);
    }
    // Exactly one rule is allowed under 12px: the uppercase "DEMO IMAGERY" pill, at 11px.
    expect(small).toEqual(["font: 600 11px"]);
  });

  it("every transition and animation in the landing sheet is switched off for reduced motion", () => {
    const text = sheet("landing");
    const reduced = text.slice(text.indexOf("prefers-reduced-motion"));
    for (const sel of [".rv", ".hero-eyebrow", ".l-hero h1", ".gap-stage", ".cap-row", ".f-row .f-ci"]) expect(reduced, sel).toContain(sel);
  });
});
