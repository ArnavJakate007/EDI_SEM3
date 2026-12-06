import { renderHook } from "@testing-library/react";
import { expect, test } from "vitest";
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
