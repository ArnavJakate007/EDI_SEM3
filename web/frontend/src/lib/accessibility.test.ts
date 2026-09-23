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

const AA_NORMAL = 4.5;
const AA_LARGE = 3.0;      // >=24px or >=18.66px bold

describe("token contrast (WCAG 2.1 AA)", () => {
  const themes: Array<[string, Record<string, string>]> = [["light", LIGHT], ["dark", DARK]];

  it.each(themes)("%s: body and muted text on both grounds", (_name, t) => {
    expect(contrastRatio(t["--text"], t["--bg"])).toBeGreaterThanOrEqual(AA_NORMAL);
    expect(contrastRatio(t["--text"], t["--surface"])).toBeGreaterThanOrEqual(AA_NORMAL);
    expect(contrastRatio(t["--text-muted"], t["--surface"])).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: header text on the lavender header", (_name, t) => {
    // The spec's white-on-lavender measured ~3.0:1 in dark mode, which is why the
    // header and every accent fill carry near-black text instead.
    expect(contrastRatio(t["--header-text"] ?? LIGHT["--header-text"], t["--header-bg"]))
      .toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it.each(themes)("%s: text on every flat accent fill", (_name, t) => {
    const onAccent = t["--on-accent"] ?? LIGHT["--on-accent"];
    for (const accent of ["--model", "--baseline", "--success", "--warning", "--critical"]) {
      const ratio = contrastRatio(onAccent, t[accent] ?? LIGHT[accent]);
      expect(ratio, `${accent} in ${_name}`).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it.each(themes)("%s: borders stay visible against their surface", (_name, t) => {
    // Borders are structure here, not decoration: they carry the whole design.
    expect(contrastRatio(t["--border"], t["--surface"])).toBeGreaterThanOrEqual(AA_LARGE);
  });

  it("the inverted (pressed) button is legible in both themes", () => {
    for (const t of [LIGHT, DARK]) {
      expect(contrastRatio(t["--bg"], t["--border"])).toBeGreaterThanOrEqual(AA_NORMAL);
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
    expect(contrastRatio("#767676", "#FFFFFF")).toBeGreaterThanOrEqual(4.5);  // the AA boundary grey
  });

  it("parses short and long hex", () => {
    expect(parseHex("#fff")).toEqual([255, 255, 255]);
    expect(parseHex("0A0A0A")).toEqual([10, 10, 10]);
    expect(() => parseHex("nope")).toThrow();
  });

  it("reads the real token blocks", () => {
    expect(LIGHT["--model"]).toBe("#00C2A8");
    expect(DARK["--bg"]).toBe("#121212");
  });
});
