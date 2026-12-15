import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { lut, type ColormapName } from "./colormaps";
import {
  contrastRatio, luminance, parseHex, parseTokens, resolveToken, simulate, type RGB,
} from "./contrast";

// The tokens the app actually ships, read from the stylesheet rather than repeated
// here: a test against a copy of the palette would pass while the page failed.
// Resolved from the project root: under jsdom, import.meta.url is an http URL.
const CSS = readFileSync(resolve(process.cwd(), "src/styles/tokens.css"), "utf8");
const LIGHT_OWN = parseTokens(CSS, ":root {");
const DARK_OWN = parseTokens(CSS, ':root[data-theme="dark"]');
const DARK_MEDIA_OWN = parseTokens(CSS, ':root:not([data-theme="light"])');

// The dark blocks only override what differs; everything else (aliases, spacing,
// radii) comes from :root, exactly as the cascade does.
const LIGHT = { ...LIGHT_OWN };
const DARK = { ...LIGHT_OWN, ...DARK_OWN };
const colour = (t: Record<string, string>, name: string) => resolveToken(t, name);
const ratio = (t: Record<string, string>, a: string, b: string) =>
  contrastRatio(colour(t, a), colour(t, b));

const AA_NORMAL = 4.5;
const NON_TEXT = 3.0;      // WCAG 1.4.11: controls, state indicators, focus rings

const themes: Array<[string, Record<string, string>]> = [["light", LIGHT], ["dark", DARK]];

/** The six scientific data-state colours. Each has exactly one meaning. */
const SEMANTIC = [
  "--c-synthetic", "--c-truth", "--c-model-advantage",
  "--c-baseline-advantage", "--c-neutral", "--c-critical",
] as const;

describe("theme declarations", () => {
  it("the system-preference dark block is identical to the explicit dark block", () => {
    // Declared twice because of CSS syntax; a drift between them would give system
    // and explicit dark users different palettes.
    expect(DARK_MEDIA_OWN).toEqual(DARK_OWN);
  });

  it("every colour token a theme overrides in dark has a light counterpart", () => {
    for (const name of Object.keys(DARK_OWN)) {
      expect(LIGHT_OWN, `${name} missing from :root`).toHaveProperty(name);
    }
  });

  it("the retired neo-brutalist accents are gone", () => {
    for (const name of ["--model", "--baseline", "--shadow-offset", "--shadow-offset-sm", "--shadow-offset-lg"]) {
      expect(LIGHT_OWN, name).not.toHaveProperty(name);
    }
  });

  it("borders are thin and shadows are soft (no hard offset shadows)", () => {
    for (const [, t] of themes) {
      expect(parseFloat(t["--border-width"])).toBeLessThanOrEqual(1);
      expect(parseFloat(t["--border-width-heavy"])).toBeLessThanOrEqual(2);
      for (const name of ["--shadow", "--shadow-sm", "--shadow-lg"]) {
        expect(t[name], name).not.toMatch(/(^|,)\s*\d+px\s+\d+px\s+0(px)?\s+0(px)?\s+(var|#|rgb)/);
      }
    }
  });
});

describe("token contrast (WCAG 2.1 AA)", () => {
  it.each(themes)("%s: body and muted text on every surface", (_name, t) => {
    for (const ground of ["--bg", "--surface", "--surface-2"]) {
      expect(ratio(t, "--text", ground), `text on ${ground}`).toBeGreaterThanOrEqual(AA_NORMAL);
      expect(ratio(t, "--text-muted", ground), `muted on ${ground}`).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it.each(themes)("%s: the figure units (min, kt, hPa) on every surface", (_name, t) => {
    // The ledger and storm brief set units in their own ink; it was the photo
    // duotone's pale moon in both themes, unreadable on the light ground.
    for (const ground of ["--bg", "--surface", "--surface-2"]) {
      expect(ratio(t, "--text-unit", ground), `unit on ${ground}`).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it.each(themes)("%s: header text on the header surface", (_name, t) => {
    // Was "header text on the lavender header"; the header is now an elevated
    // surface, and its text must still clear AA.
    expect(ratio(t, "--header-text", "--header-bg")).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: text on the accent fill and the soft highlight", (_name, t) => {
    expect(ratio(t, "--on-accent", "--accent")).toBeGreaterThanOrEqual(AA_NORMAL);
    expect(ratio(t, "--text", "--accent-soft")).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: text on every semantic and status fill", (name, t) => {
    // Was "text on every flat accent fill" over --model/--baseline/--success/
    // --warning/--critical; now the six data-state fills plus the success status.
    for (const fill of SEMANTIC) {
      expect(ratio(t, "--on-c", fill), `${fill} in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
    }
    expect(ratio(t, "--on-status", "--success"), `--success in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: semantic colours are readable as text/marks on the panel surface", (name, t) => {
    for (const token of SEMANTIC) {
      expect(ratio(t, token, "--surface"), `${token} on surface in ${name}`).toBeGreaterThanOrEqual(AA_NORMAL);
      expect(ratio(t, token, "--bg"), `${token} on bg in ${name}`).toBeGreaterThanOrEqual(NON_TEXT);
    }
  });

  it.each(themes)("%s: synthetic stays visible on the dark thermal stage", (_name, t) => {
    // The one semantic colour drawn straight onto the image stage (flow vectors,
    // timeline marker over thumbnails). The stage is dark in both themes.
    expect(ratio(t, "--c-synthetic", "--stage-bg")).toBeGreaterThanOrEqual(NON_TEXT);
  });
});

describe("non-text contrast (WCAG 1.4.11, 3:1)", () => {
  it.each(themes)("%s: control and indicator borders against every surface", (name, t) => {
    // --border outlines buttons, inputs, selects, range tracks and map controls.
    for (const ground of ["--bg", "--surface", "--surface-2"]) {
      expect(ratio(t, "--border", ground), `border on ${ground} in ${name}`).toBeGreaterThanOrEqual(NON_TEXT);
    }
  });

  it.each(themes)("%s: accent marks (focus ring, playhead, range thumb, progress)", (name, t) => {
    for (const ground of ["--bg", "--surface", "--surface-2"]) {
      expect(ratio(t, "--accent", ground), `accent on ${ground} in ${name}`).toBeGreaterThanOrEqual(NON_TEXT);
      expect(ratio(t, "--accent-steel", ground), `steel on ${ground} in ${name}`).toBeGreaterThanOrEqual(NON_TEXT);
    }
  });

  it.each(themes)("%s: the dashed warning outline on its chip", (_name, t) => {
    expect(ratio(t, "--warning", "--surface-2")).toBeGreaterThanOrEqual(NON_TEXT);
  });

  it.each(themes)("%s: decorative dividers are visible but deliberately soft", (_name, t) => {
    // Exempt from 3:1 (they identify no control and carry no state), but they must
    // not vanish, and must stay quieter than the control border.
    const divider = ratio(t, "--divider", "--surface");
    expect(divider).toBeGreaterThan(1.05);
    expect(divider).toBeLessThan(ratio(t, "--border", "--surface"));
  });

  it("the selected (inverted) button is legible in both themes", () => {
    // Was bg-on-border (the old inverted pill); the selected state is now the
    // accent fill, held to the same 4.5:1.
    for (const [, t] of themes) {
      expect(ratio(t, "--on-accent", "--accent")).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it.each(themes)("%s: a chosen toggle (tinted, azure edge) is legible and its edge visible", (_name, t) => {
    expect(ratio(t, "--text", "--accent-soft")).toBeGreaterThanOrEqual(AA_NORMAL);
    for (const ground of ["--accent-soft", "--surface", "--surface-2"]) {
      expect(ratio(t, "--accent", ground), `edge on ${ground}`).toBeGreaterThanOrEqual(NON_TEXT);
    }
  });
});

describe("semantic data colours stay distinguishable", () => {
  const kinds = [undefined, "protanopia", "deuteranopia", "tritanopia"] as const;
  const MIN_DISTANCE = 35;   // RGB distance after simulation; paired with text/pattern anyway

  it.each(themes)("%s: all six pairs differ for normal and dichromatic vision", (name, t) => {
    for (const kind of kinds) {
      for (let i = 0; i < SEMANTIC.length; i += 1) {
        for (let j = i + 1; j < SEMANTIC.length; j += 1) {
          let a = parseHex(colour(t, SEMANTIC[i]));
          let b = parseHex(colour(t, SEMANTIC[j]));
          if (kind) { a = simulate(a, kind); b = simulate(b, kind); }
          const distance = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          expect(
            distance,
            `${SEMANTIC[i]} vs ${SEMANTIC[j]} under ${kind ?? "normal"} vision (${name})`,
          ).toBeGreaterThanOrEqual(MIN_DISTANCE);
        }
      }
    }
  });

  it.each(themes)("%s: the reference-wind colour is not one of the data-state colours", (_name, t) => {
    const reference = colour(t, "--c-reference");
    for (const token of SEMANTIC) expect(colour(t, token)).not.toBe(reference);
  });

  it("the compatibility alias --critical points at the semantic token", () => {
    for (const [, t] of themes) expect(colour(t, "--critical")).toBe(colour(t, "--c-critical"));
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
    expect(contrastRatio("#767676", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);  // the AA boundary grey
  });

  it("parses short and long hex", () => {
    expect(parseHex("#fff")).toEqual([255, 255, 255]);
    expect(parseHex("0A0A0A")).toEqual([10, 10, 10]);
    expect(() => parseHex("nope")).toThrow();
  });

  it("reads the real token blocks", () => {
    expect(LIGHT_OWN["--c-synthetic"]).toBe("#1F7B97");
    expect(DARK["--bg"]).toBe("#05070C");
    expect(DARK["--c-truth"]).toBe("#DBB26D");
  });

  it("resolves var() aliases and rejects undefined tokens", () => {
    expect(resolveToken({ "--a": "var(--b)", "--b": "#fff" }, "--a")).toBe("#fff");
    expect(() => resolveToken({}, "--nope")).toThrow();
    expect(() => resolveToken({ "--a": "var(--a)" }, "--a")).toThrow();
  });
});
