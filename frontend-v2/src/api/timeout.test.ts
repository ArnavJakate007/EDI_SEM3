import { describe, expect, it } from "vitest";
import { DEFAULT_REQUEST_TIMEOUT_MS, timeoutFrom } from "./timeout";

describe("request timeout setting", () => {
  it("uses a whole number of milliseconds inside the limits", () => {
    expect(timeoutFrom("90000")).toBe(90_000);
    expect(timeoutFrom(" 1000 ")).toBe(1_000);
  });
  it("falls back to the default for anything else", () => {
    for (const raw of [undefined, "", "abc", "0", "-5", "999", "1500.5", "600001", "30s", "Infinity"]) {
      expect(timeoutFrom(raw)).toBe(DEFAULT_REQUEST_TIMEOUT_MS);
    }
  });
});
