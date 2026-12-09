import { afterEach, beforeEach, expect, test } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { applyInitialTheme, useTheme } from "./useTheme";

beforeEach(() => {
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});
afterEach(() => localStorage.clear());

test("a visitor with no saved preference starts in dark", () => {
  applyInitialTheme();
  expect(document.documentElement.dataset.theme).toBe("dark");
  const { result } = renderHook(() => useTheme());
  expect(result.current.choice).toBe("dark");
  expect(result.current.resolved).toBe("dark");
});

test("a saved light preference is honoured", () => {
  localStorage.setItem("sattsr.theme", "light");
  applyInitialTheme();
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(renderHook(() => useTheme()).result.current.choice).toBe("light");
});

test("a saved system preference stays on system (no data-theme stamped)", () => {
  localStorage.setItem("sattsr.theme", "system");
  applyInitialTheme();
  expect(document.documentElement.dataset.theme).toBeUndefined();
  expect(renderHook(() => useTheme()).result.current.choice).toBe("system");
});

test("cycling persists every choice, including system, and updates data-theme", () => {
  const { result } = renderHook(() => useTheme());   // dark
  act(() => result.current.cycle());                  // dark -> system
  expect(localStorage.getItem("sattsr.theme")).toBe("system");
  expect(document.documentElement.dataset.theme).toBeUndefined();
  act(() => result.current.cycle());                  // -> light
  expect(localStorage.getItem("sattsr.theme")).toBe("light");
  expect(document.documentElement.dataset.theme).toBe("light");
});
