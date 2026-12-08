import { useLayoutEffect } from "react";

/**
 * The landing page is always dark, regardless of the dashboard's own theme
 * toggle. Restores whatever `data-theme` held before, so a visit to the
 * landing page never overrides a preference the visitor set in the dashboard.
 * Runs before paint (useLayoutEffect) so a light-themed visitor never sees a
 * flash of the wrong theme on first load.
 */
export function useForceDarkTheme(): void {
  useLayoutEffect(() => {
    const prior = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = "dark";
    return () => {
      if (prior === undefined) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = prior;
    };
  }, []);
}
