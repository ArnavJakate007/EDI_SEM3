import { useCallback, useSyncExternalStore } from "react";
import { HealthMonitor } from "../api/health";
import { backendReachable } from "../api/live";

/** One monitor for the page, so every view agrees on whether the backend is answering. */
export const backendHealth = new HealthMonitor(() => backendReachable(4000));

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => { if (!document.hidden && backendHealth.down) backendHealth.nudge(); });
}

/** Whether the live backend has stopped answering, so no view keeps saying LIVE over a dead one. */
export function useBackendHealth(live: boolean) {
  const subscribe = useCallback((changed: () => void) => (live ? backendHealth.subscribe(changed) : () => undefined), [live]);
  const down = useSyncExternalStore(subscribe, () => backendHealth.down);
  const check = useCallback(() => backendHealth.nudge(), []);
  return { down: live && down, check };
}
