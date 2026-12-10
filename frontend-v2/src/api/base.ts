// Where the backend lives. Every URL the live client builds goes through `apiUrl`, so there is exactly one
// place to change it.
//
//   (default)            same origin: "/api/..." . Works with the Vite dev/preview proxy (SATTSR_API_URL), with a
//                        reverse proxy, and when the FastAPI app serves this build itself (it mounts web/static at "/").
//   VITE_API_BASE=...    a different origin, fixed at BUILD time, e.g. VITE_API_BASE=https://sattsr.example.org npm run build.
//                        The browser then makes cross-origin requests, so the backend must send CORS headers: the current
//                        FastAPI app does not (it only sets Access-Control-Expose-Headers on /field). Until it does, prefer
//                        a same-origin deployment.

/** Join an origin (possibly empty, possibly with trailing slashes) and an absolute path. */
export function joinBase(base: string | undefined, path: string): string {
  return `${(base ?? "").trim().replace(/\/+$/, "")}${path}`;
}

export const apiUrl = (path: string): string => joinBase(import.meta.env.VITE_API_BASE as string | undefined, path);
