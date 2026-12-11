import { describe, expect, it } from "vitest";
import { OUTLINE, SELECTION } from "./outline";

const css = import.meta.glob("../styles/*.css", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const value = (sheet: string, token: string) => new RegExp(`${token}:\\s*(#[0-9a-f]{6})`, "i").exec(css[`../styles/${sheet}.css`])![1].toLowerCase();

describe("provenance on the canvas", () => {
  it("uses the same colours as the stylesheet", () => {
    expect(OUTLINE.observed.colour).toBe(value("app", "--obs"));
    expect(OUTLINE.synthetic.colour).toBe(value("app", "--syn"));
    expect(OUTLINE.model).toEqual(OUTLINE.synthetic);
    expect(OUTLINE.truth.colour).toBe(value("app", "--truth"));
    expect(OUTLINE.error.colour).toBe(value("app", "--err"));
    expect(OUTLINE.baseline.colour).toBe(value("research", "--violet"));
    expect(OUTLINE.sigma.colour).toBe(value("tokens", "--role-uncertainty"));
    expect(SELECTION).toBe(value("tokens", "--ion-strong"));
  });

  it("gives baseline, error and uncertainty three different identities, none of them a data or selection hue", () => {
    const three = [OUTLINE.baseline.colour, OUTLINE.error.colour, OUTLINE.sigma.colour];
    expect(new Set(three).size).toBe(3);
    for (const c of three) expect([OUTLINE.observed.colour, OUTLINE.synthetic.colour, OUTLINE.truth.colour, value("tokens", "--ion")]).not.toContain(c);
  });
});
