// How long one request for a run or a frame may take before it counts as failed.
//
// The default has NOT been measured against a real SatTSR backend. It is deliberately generous, because the cost of
// waiting too long is a spinner, and the cost of giving up too early is calling a working backend broken.
// Change it at BUILD time, in milliseconds:  VITE_REQUEST_TIMEOUT_MS=120000 npm run build
//
// A request that times out says nothing about the backend as a whole; that is decided by health.ts.

export const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;
export const MIN_REQUEST_TIMEOUT_MS = 1_000;
export const MAX_REQUEST_TIMEOUT_MS = 600_000;

/** Anything that is not a whole number inside the limits is ignored in favour of the default. */
export function timeoutFrom(raw: string | undefined): number {
  const n = Number((raw ?? "").trim());
  return Number.isInteger(n) && n >= MIN_REQUEST_TIMEOUT_MS && n <= MAX_REQUEST_TIMEOUT_MS ? n : DEFAULT_REQUEST_TIMEOUT_MS;
}

export const REQUEST_TIMEOUT_MS = timeoutFrom(import.meta.env?.VITE_REQUEST_TIMEOUT_MS as string | undefined);
