import { useEffect, useRef, useState, type ReactNode } from "react";
import { demoFrames, type DemoFrames } from "./frames";
import { hrefFor, onLinkClick, type View } from "../shell/router";
import { Glyph } from "../ui/icons";

/** Illustrative frames, requested after the first paint so they never compete with the hero scene. */
export function useDemoFrames(): DemoFrames | null {
  const [f, setF] = useState<DemoFrames | null>(null);
  useEffect(() => {
    let live = true;
    const go = () => demoFrames().then((x) => live && setF(x)).catch(() => undefined);
    const id = window.setTimeout(go, 900);
    return () => { live = false; window.clearTimeout(id); };
  }, []);
  return f;
}

export type Prov = "observed" | "synthetic" | "truth" | "neutral" | "error";

/** A demo frame with its provenance drawn as a border (solid / dashed / double), never colour alone. */
export function FrameCanvas({ src, prov, pixelated, label, className }: { src: HTMLCanvasElement | undefined; prov: Prov; pixelated?: boolean; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c || !src) return;
    c.width = src.width; c.height = src.height;
    c.getContext("2d")!.drawImage(src, 0, 0);
    c.dataset.ready = "1";
  }, [src]);
  return <canvas ref={ref} className={`fr fr-${prov}${pixelated ? " px" : ""}${className ? ` ${className}` : ""}`} role="img" aria-label={label} width={288} height={224} />;
}

export function ProvTag({ prov, children }: { prov: "observed" | "synthetic" | "truth"; children: ReactNode }) {
  return <span className={`ptag ptag-${prov}`}><Glyph role={prov} />{children}</span>;
}

/** An in-app link that keeps the selected source/run, and works with history. */
export function AppLink({ view, extra, className, children, testId }: { view: View; extra?: Record<string, string | number | undefined>; className?: string; children: ReactNode; testId?: string }) {
  return <a className={className} href={hrefFor(view, extra)} onClick={onLinkClick} data-testid={testId}>{children}</a>;
}

export function Arrow() {
  return <svg className="arrow" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 8h10M9 4l4 4-4 4" /></svg>;
}

/** Marks illustrative (generated) imagery wherever it appears. */
export function DemoNote({ children }: { children?: ReactNode }) {
  return <p className="demo-note"><b>Demo imagery</b> {children ?? "Generated scene, not satellite data."}</p>;
}
