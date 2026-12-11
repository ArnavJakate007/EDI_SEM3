import { useEffect, useRef, useState } from "react";
import { canvasOpacity, type ScrollState } from "./math";
import type { SceneHandle } from "./earth";
import { PHONE_QUERY } from "../styles/breakpoints";

// The 3D layer behind the whole landing page. Three.js is loaded lazily, and only when WebGL works;
// otherwise (or if anything throws) the static poster stays and the page carries on.

type Listener = (s: ScrollState) => void;
const listeners = new Set<Listener>();
let latest: ScrollState = { hero: 0, end: 0 };
/** Called by the page on scroll. */
export function publishScroll(s: ScrollState) { latest = s; listeners.forEach((l) => l(s)); }

/**
 * The one WebGL2 context for the hero, created on the real canvas and handed to three.js. (three.js needs WebGL2.
 * Creating a throwaway context to probe support, then a second one for the renderer, doubled a start-up cost that is
 * large on slow GPUs.) Attributes must be chosen here, because a canvas keeps the first context it is given.
 */
function acquireContext(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  try { return canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" }) as WebGL2RenderingContext | null; }
  catch { return null; }
}

export type SceneState = "loading" | "ready" | "fallback";

export function HeroScene({ textureBase = "/earth" }: { textureBase?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<SceneState>("loading");
  const [reason, setReason] = useState("");
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    const el = canvas.current, box = wrap.current;
    if (!el || !box) return;
    const fail = (why: string) => { setReason(why); setState("fallback"); };
    if (new URLSearchParams(window.location.search).get("webgl") === "off") { fail("disabled by ?webgl=off"); return; }
    const gl = acquireContext(el);
    if (!gl) { fail("WebGL 2 is not available"); return; }

    let handle: SceneHandle | null = null, dead = false, ro: ResizeObserver | null = null;
    const onLost = (e: Event) => { e.preventDefault(); fail("WebGL context lost"); handle?.setRunning(false); };
    el.addEventListener("webglcontextlost", onLost);

    const lowPower = window.matchMedia(PHONE_QUERY).matches || (navigator.hardwareConcurrency ?? 8) <= 2;
    import("./earth")
      .then(({ createEarth }) => createEarth({ canvas: el, context: gl, lowPower, reducedMotion: reduced, textureBase }))
      .then((h) => {
        if (dead) { h.dispose(); return; }
        handle = h;
        const fit = () => h.resize(box.clientWidth, box.clientHeight);
        fit();
        ro = new ResizeObserver(fit); ro.observe(box);
        const apply = (s: ScrollState) => {
          const op = canvasOpacity(s);
          box.style.opacity = String(op);
          h.setScroll(s);
          h.setRunning(op > 0.01 && !document.hidden);
        };
        listeners.add(apply); apply(latest);
        const vis = () => h.setRunning(canvasOpacity(latest) > 0.01 && !document.hidden);
        document.addEventListener("visibilitychange", vis);
        (el as HTMLCanvasElement & { _cleanup?: () => void })._cleanup = () => { listeners.delete(apply); document.removeEventListener("visibilitychange", vis); };
        setState("ready");
      })
      .catch((e) => { if (!dead) fail(e instanceof Error ? e.message : String(e)); });

    return () => {
      dead = true;
      el.removeEventListener("webglcontextlost", onLost);
      (el as HTMLCanvasElement & { _cleanup?: () => void })._cleanup?.();
      ro?.disconnect();
      handle?.dispose();
    };
  }, [reduced, textureBase]);

  // In fallback the poster has no scene to fade it, so follow the scroll directly.
  useEffect(() => {
    if (state !== "fallback" || !wrap.current) return;
    const box = wrap.current;
    const apply = (s: ScrollState) => { box.style.opacity = String(canvasOpacity(s)); };
    listeners.add(apply); apply(latest);
    return () => { listeners.delete(apply); };
  }, [state]);

  return (
    <div className="stage3d" ref={wrap} data-scene={state} data-motion={reduced ? "off" : "on"} data-testid="hero-scene" data-reason={reason || undefined}>
      <picture className="poster" aria-hidden="true">
        <source media="(max-width: 699px)" srcSet={`${textureBase}/hero-poster-tall.jpg`} />
        <img src={`${textureBase}/hero-poster-wide.jpg`} alt="" decoding="async" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
      </picture>
      <canvas ref={canvas} role="img" aria-label="Earth seen from space, with a geostationary weather satellite above the equator" data-testid="hero-canvas" />
    </div>
  );
}
