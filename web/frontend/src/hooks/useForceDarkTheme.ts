import { useEffect } from "react";

/**
 * The landing page is always dark, regardless of the dashboard's own theme
 * toggle. Restores whatever `data-theme` held before, so a visit to the
 * landing page never overrides a preference the visitor set in the dashboard.
 */
export function useForceDarkTheme(): void {
  useEffect(() => {
    const prior = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = "dark";
    return () => {
      if (prior === undefined) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = prior;
    };
  }, []);
}
