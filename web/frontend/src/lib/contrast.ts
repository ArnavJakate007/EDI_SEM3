// WCAG contrast and colour-vision simulation, used by the accessibility tests.
// The flat saturated palette looks high-contrast, which is exactly why it needs
// checking rather than assuming.

export type RGB = [number, number, number];

export function parseHex(hex: string): RGB {
  const clean = hex.trim().replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`not a hex colour: ${hex}`);
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

/** WCAG 2.1 relative luminance. */
export function luminance(rgb: RGB): number {
  const [r, g, b] = rgb.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 (identical) to 21 (black on white). */
export function contrastRatio(a: string | RGB, b: string | RGB): number {
  const la = luminance(typeof a === "string" ? parseHex(a) : a);
  const lb = luminance(typeof b === "string" ? parseHex(b) : b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Simulate dichromatic vision with the Machado, Oliveira & Fernandes (2009)
 * severity-1.0 matrices, the standard linear approximation.
 */
const MACHADO: Record<"protanopia" | "deuteranopia" | "tritanopia", number[][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.011820, 0.042940, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.303900],
  ],
};

export function simulate(rgb: RGB, kind: keyof typeof MACHADO): RGB {
  const m = MACHADO[kind];
  return m.map((row) =>
    Math.max(0, Math.min(255, Math.round(row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]))),
  ) as RGB;
}

/** Parse the `--name: value;` declarations out of one CSS block. */
export function parseTokens(css: string, selector: string): Record<string, string> {
  // Comments first: tokens.css documents its own selectors, and a naive search
  // finds the explanation instead of the rule.
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`selector not found: ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  const out: Record<string, string> = {};
  for (const line of css.slice(open + 1, close).split("\n")) {
    const match = /^\s*(--[\w-]+)\s*:\s*([^;]+);/.exec(line);
    if (match) out[match[1]] = match[2].trim();
  }
  return out;
}

/**
 * Resolve a token to a literal colour, following `var(--other)` aliases (the
 * stylesheet uses them: --critical -> --c-critical, --header-bg -> --surface-2).
 * `tokens` must already be the merged view of one theme.
 */
export function resolveToken(tokens: Record<string, string>, name: string, depth = 0): string {
  const value = tokens[name];
  if (value === undefined) throw new Error(`token not defined: ${name}`);
  const alias = /^var\((--[\w-]+)\)$/.exec(value);
  if (!alias) return value;
  if (depth > 8) throw new Error(`token alias loop at ${name}`);
  return resolveToken(tokens, alias[1], depth + 1);
}
