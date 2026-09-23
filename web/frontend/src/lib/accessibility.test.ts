import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lut, type ColormapName } from "./colormaps";
import { contrastRatio, luminance, parseHex, parseTokens, simulate, type RGB } from "./contrast";

// The tokens the app actually ships, read from the stylesheet rather than repeated
// here: a test against a copy of the palette would pass while the page failed.
// Resolved from the project root: under jsdom, import.meta.url is an http URL.
const CSS = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const LIGHT = parseTokens(CSS, ":root {");
const DARK = parseTokens(CSS, ':root[data-theme="dark"]');
// Dark reaches viewers two ways: the OS preference and the explicit toggle. They
// are separate blocks, so they are checked against each other, not assumed equal.
const DARK_MEDIA = parseTokens(CSS, ":root:not(");

const AA_NORMAL = 4.5;
const NON_TEXT = 3.0;      // WCAG 1.4.11, for the boundary of a control

/** Dark redefines only what changes, so fall back to the light value. */
function token(theme: Record<string, string>, name: string): string {
  return theme[name] ?? LIGHT[name];
}

describe("token contrast (WCAG 2.1 AA)", () => {
  const themes: Array<[string, Record<string, string>]> = [["light", LIGHT], ["dark", DARK]];

  it.each(themes)("%s: every text colour on both grounds", (name, t) => {
    for (const text of ["--text-primary", "--text-secondary", "--text-muted"]) {
      for (const ground of ["--background", "--surface", "--surface-secondary"]) {
        const ratio = contrastRatio(token(t, text), token(t, ground));
        expect(ratio, `${text} on ${ground} in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
      }
    }
  });

  it.each(themes)("%s: the primary button and links", (name, t) => {
    // teal-700 is the only teal that carries text; teal-500 marks and indicators
    // never do, because white on it measures 2.49:1.
    expect(contrastRatio(token(t, "--text-on-accent"), token(t, "--teal-700")),
      `primary button in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
    expect(contrastRatio(token(t, "--teal-700"), token(t, "--surface")),
      `link in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: the selected run in the explorer", (name, t) => {
    expect(contrastRatio(token(t, "--accent-ink"), token(t, "--teal-100")),
      `selected run in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: every status chip reads on its own background", (name, t) => {
    const pairs: Array<[string, string]> = [
      ["--accent-ink", "--observed-bg"],
      ["--synthetic-ink", "--synthetic-bg"],
      ["--success-ink", "--success-bg"],
      ["--warning-ink", "--warning-bg"],
      ["--error-ink", "--error-bg"],
    ];
    for (const [ink, bg] of pairs) {
      expect(contrastRatio(token(t, ink), token(t, bg)), `${ink} in ${name}`)
        .toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it.each(themes)("%s: a control's boundary is identifiable", (name, t) => {
    // Hairline --border is decorative; --border-control draws inputs and
    // secondary buttons, so it has to clear the non-text threshold.
    expect(contrastRatio(token(t, "--border-control"), token(t, "--surface")),
      `control border in ${name}`).toBeGreaterThanOrEqual(NON_TEXT);
  });

  it("status colours stay distinguishable from teal for colour-blind viewers", () => {
    const observed = parseHex(LIGHT["--teal-700"]);
    const synthetic = parseHex(LIGHT["--synthetic"]);
    for (const kind of ["protanopia", "deuteranopia"] as const) {
      const [a, b] = [simulate(observed, kind), simulate(synthetic, kind)];
      const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      expect(distance, `observed vs synthetic under ${kind}`).toBeGreaterThan(40);
    }
  });
});

describe("scientific colormaps under colour-vision deficiency", () => {
  const sequential: ColormapName[] = ["viridis", "inferno"];

  const lightnessCurve = (name: ColormapName, kind?: "protanopia" | "deuteranopia" | "tritanopia") => {
    const table = lut(name);
    const out: number[] = [];
    for (let i = 0; i < 256; i += 8) {
      const rgb: RGB = [table[i * 3], table[i * 3 + 1], table[i * 3 + 2]];
      out.push(luminance(kind ? simulate(rgb, kind) : rgb));
    }
    return out;
  };

  it.each(sequential)("%s stays monotonically lighter for every colour vision", (name) => {
    for (const kind of [undefined, "protanopia", "deuteranopia", "tritanopia"] as const) {
      const curve = lightnessCurve(name, kind);
      const rising = curve.every((v, i) => i === 0 || v >= curve[i - 1] - 0.02);
      expect(rising, `${name} under ${kind ?? "normal"} vision`).toBe(true);
    }
  });

  it("the diverging maps keep their two ends distinguishable", () => {
    for (const name of ["RdBu", "RdYlGn"] as ColormapName[]) {
      const table = lut(name);
      const low: RGB = [table[0], table[1], table[2]];
      const high: RGB = [table[765], table[766], table[767]];
      for (const kind of ["protanopia", "deuteranopia"] as const) {
        const [a, b] = [simulate(low, kind), simulate(high, kind)];
        const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        expect(distance, `${name} ends under ${kind}`).toBeGreaterThan(40);
      }
    }
  });
});

describe("contrast maths", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrastRatio("#FFFFFF", "#FFFFFF")).toBeCloseTo(1, 5);
    expect(contrastRatio("#767676", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
  });

  it("parses short and long hex", () => {
    expect(parseHex("#fff")).toEqual([255, 255, 255]);
    expect(parseHex("0A0A0A")).toEqual([10, 10, 10]);
    expect(() => parseHex("nope")).toThrow();
  });

  it("both dark blocks define the same tokens", () => {
    // A token added to only one of them renders one theme's text on the other's
    // ground for every viewer who never touched the toggle.
    expect(Object.keys(DARK_MEDIA).sort()).toEqual(Object.keys(DARK).sort());
    for (const key of Object.keys(DARK)) {
      expect(DARK_MEDIA[key], `${key} differs between the dark blocks`).toBe(DARK[key]);
    }
  });

  it("reads the real token blocks", () => {
    expect(LIGHT["--teal-700"]).toBe("#0F766E");
    expect(LIGHT["--background"]).toBe("#F6FBFA");
    expect(DARK["--background"]).toBe("#0B1918");
  });
});
