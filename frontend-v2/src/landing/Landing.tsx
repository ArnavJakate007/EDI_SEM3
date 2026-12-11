import { useCallback, useEffect, useRef, useState } from "react";
import { Capabilities } from "./Capabilities";
import { Evidence } from "./Evidence";
import { Finale } from "./Finale";
import { Gap } from "./Gap";
import { HeroScene, publishScroll } from "./HeroScene";
import { Method } from "./Method";
import { Arrow, AppLink, ProvTag } from "./shared";
import { clamp, gapPhase, progress, scrollState, stickyProgress } from "./math";
import { hrefFor } from "../shell/router";
import "../styles/landing.css";

const ANCHORS = [
  { id: "gap", label: "The gap" },
  { id: "method", label: "Method" },
  { id: "capabilities", label: "Capabilities" },
  { id: "evidence", label: "Evidence" },
];

/** The front door. Scrolls inside its own container (like the other views), with a fixed 3D layer behind. */
export default function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const gap = useRef<HTMLElement>(null);
  const method = useRef<HTMLElement>(null);
  const [active, setActive] = useState("");

  const goTo = useCallback((id: string) => {
    const el = root.current?.querySelector<HTMLElement>(`#${id}`);
    if (!el || !root.current) return;
    const r = root.current;
    // The gap section is a tall scroll-scrubbed stage; land at its start.
    r.scrollTo({ top: el.getBoundingClientRect().top - r.getBoundingClientRect().top + r.scrollTop - (id === "gap" ? 0 : 56), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    const el = root.current!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0, pending = false;

    const update = () => {
      pending = false;
      const vh = el.clientHeight, st = el.scrollTop, top = el.getBoundingClientRect().top;
      publishScroll(scrollState(st, vh, el.scrollHeight));
      el.dataset.scrolled = st > 24 ? "1" : "0";
      // Reading progress (always on: it is information, not motion) and the section the reader is in.
      el.style.setProperty("--sp", clamp(st / Math.max(1, el.scrollHeight - vh)).toFixed(4));
      let cur = "";
      for (const a of ANCHORS) {
        const n = el.querySelector<HTMLElement>(`#${a.id}`);
        if (n && n.getBoundingClientRect().top - top <= vh * 0.4) cur = a.id;
      }
      setActive((p) => (p === cur ? p : cur));
      if (reduced) return;
      el.style.setProperty("--hero", clamp(st / (vh * 0.9)).toFixed(4));
      if (gap.current) {
        const r = gap.current.getBoundingClientRect();
        const p = stickyProgress(r.top - top, r.height, vh);
        gap.current.style.setProperty("--p", p.toFixed(4));
        gap.current.dataset.phase = String(gapPhase(p));
      }
      if (method.current) {
        const r = method.current.getBoundingClientRect();
        method.current.style.setProperty("--mp", progress(top + vh * 0.55 - r.top, 0, r.height).toFixed(4));
      }
    };
    const onScroll = () => { if (!pending) { pending = true; raf = requestAnimationFrame(update); } };

    if (reduced) {
      // Static, fully revealed: the timeline shows its final state and nothing is scrubbed.
      if (gap.current) { gap.current.style.setProperty("--p", "1"); gap.current.dataset.phase = "3"; }
      if (method.current) method.current.style.setProperty("--mp", "1");
    }
    el.classList.add("js");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { (e.target as HTMLElement).classList.add("in"); io.unobserve(e.target); }
    }, { root: el, threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    el.querySelectorAll(".rv").forEach((n) => io.observe(n));

    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    update();
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); io.disconnect(); };
  }, []);

  return (
    <div className="landing" ref={root} data-testid="landing" data-scrolled="0">
      <a className="skip" href="#top" onClick={(e) => { e.preventDefault(); root.current?.querySelector<HTMLElement>("#top")?.focus(); }}>Skip to content</a>
      <HeroScene />

      <header className="lnav">
        <a className="lbrand" href={hrefFor("home")} aria-label="SatTSR, back to top" data-testid="brand" onClick={(e) => { e.preventDefault(); root.current?.scrollTo({ top: 0, behavior: "smooth" }); }}>
          <b>Sat<i>TSR</i></b>
        </a>
        <nav className="lnav-links" aria-label="Page sections">
          {ANCHORS.map((a) => <a key={a.id} href={`#${a.id}`} aria-current={active === a.id ? "location" : undefined} onClick={(e) => { e.preventDefault(); goTo(a.id); }}>{a.label}</a>)}
        </nav>
        <span className="lnav-cta">
          <AppLink view="research" className="lnav-link" testId="nav-research">Research</AppLink>
          <AppLink view="console" className="btn-pri sm" testId="nav-console">Open Console</AppLink>
        </span>
        <i className="lnav-prog" aria-hidden="true" />
      </header>

      <main id="top" tabIndex={-1}>
        <section className="l-hero" data-testid="hero" aria-labelledby="hero-h">
          <div className="wrap l-hero-grid">
            <div className="l-hero-copy">
              <p className="hero-eyebrow"><i className="eb-dot" aria-hidden="true" />Temporal super-resolution · geostationary thermal infrared</p>
              <h1 id="hero-h">Between two scans, the clouds <em>keep moving.</em></h1>
              <p className="hero-lede">SatTSR synthesises the thermal-infrared frames a geostationary imager never recorded, so a thirty-minute record reads at fifteen. Every synthetic frame stays labelled as synthetic.</p>
              <div className="l-actions">
                <AppLink view="console" className="btn-pri xl" testId="hero-console">Open Console<Arrow /></AppLink>
                <AppLink view="research" className="btn-sec xl" testId="hero-research">Explore research</AppLink>
              </div>
              <ul className="hero-legend" aria-label="How every frame is labelled">
                <li><ProvTag prov="observed">Observed</ProvTag></li>
                <li><ProvTag prov="synthetic">Synthetic</ProvTag></li>
                <li><ProvTag prov="truth">Held-out truth</ProvTag></li>
              </ul>
            </div>
          </div>
          <div className="hud" aria-hidden="true">
            <span className="mono">Geostationary orbit · 35,786 km above the equator</span>
            <span className="mono">Period 23 h 56 min · the satellite holds one longitude</span>
            <span className="hud-fine">Schematic. Orbit radius is not to scale and the rotation is sped up.</span>
          </div>
          <a className="cue" href="#gap" onClick={(e) => { e.preventDefault(); goTo("gap"); }}>
            <span>The observation gap</span><i aria-hidden="true" />
          </a>
        </section>

        <Gap ref={gap} />
        <Method ref={method} />
        <Capabilities />
        <Evidence />
        <Finale />
      </main>
    </div>
  );
}

