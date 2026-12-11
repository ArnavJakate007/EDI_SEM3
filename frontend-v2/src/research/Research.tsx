import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { bootSource, type Boot } from "../api/boot";
import { useBackendHealth } from "../shell/useBackendHealth";
import type { RunSummary } from "../api/types";
import { ProductNav } from "../shell/ProductNav";
import { hrefFor, setParams } from "../shell/router";
import { Calibration } from "./sections/Calibration";
import { Errors } from "./sections/Errors";
import { HeadToHead } from "./sections/HeadToHead";
import { Metrics } from "./sections/Metrics";
import { Monitor } from "./sections/Monitor";
import { Motion } from "./sections/Motion";
import { Overview } from "./sections/Overview";
import { Reports } from "./sections/Reports";
import { preferredRun, useRunData, type ResearchCtx } from "./useResearch";
import { ConsoleLink } from "./ui";

export type SectionId = "overview" | "metrics" | "compare" | "calibration" | "errors" | "motion" | "monitor" | "reports";
export const SECTIONS: ReadonlyArray<{ id: SectionId; n: string; label: string; hint: string; render: (c: ResearchCtx) => ReactNode }> = [
  { id: "overview", n: "01", label: "Overview", hint: "Run, data and provenance", render: (c) => <Overview ctx={c} /> },
  { id: "metrics", n: "02", label: "Performance", hint: "Metrics frame by frame", render: (c) => <Metrics ctx={c} /> },
  { id: "compare", n: "03", label: "Head-to-head", hint: "Model against baseline", render: (c) => <HeadToHead ctx={c} /> },
  { id: "calibration", n: "04", label: "Calibration", hint: "Is σ honest?", render: (c) => <Calibration ctx={c} /> },
  { id: "errors", n: "05", label: "Error analysis", hint: "Where and when it misses", render: (c) => <Errors ctx={c} /> },
  { id: "motion", n: "06", label: "Motion", hint: "Image motion, not wind", render: (c) => <Motion ctx={c} /> },
  { id: "monitor", n: "07", label: "Monitoring", hint: "Status and events", render: (c) => <Monitor ctx={c} /> },
  { id: "reports", n: "08", label: "Reports", hint: "Evidence and downloads", render: (c) => <Reports ctx={c} /> },
];

const readSection = (): SectionId => {
  const s = new URLSearchParams(window.location.search).get("s");
  return (SECTIONS.find((x) => x.id === s)?.id ?? "overview");
};
const readFrame = () => { const f = new URLSearchParams(window.location.search).get("f"); return f === null ? null : Number(f); };

/** Top section tabs with one sliding indicator; the row scrolls sideways when it does not fit. */
function SectionNav({ active, onPick, ready }: { active: SectionId; onPick: (s: SectionId) => void; ready: Partial<Record<SectionId, "ok" | "none">> }) {
  const list = useRef<HTMLDivElement>(null);
  const [ind, setInd] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const measure = useCallback(() => {
    const el = list.current?.querySelector<HTMLElement>(`[data-s="${active}"]`);
    if (!el) return;
    setInd({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    if (list.current && list.current.scrollWidth > list.current.clientWidth) {
      list.current.scrollTo({ left: el.offsetLeft - 16, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
  }, [active]);
  useLayoutEffect(() => { measure(); }, [measure]);
  useEffect(() => {
    const ro = new ResizeObserver(measure);
    if (list.current) ro.observe(list.current);
    return () => ro.disconnect();
  }, [measure]);
  return (
    <nav className="snav" aria-label="Research sections">
      <div className="snav-list" ref={list} role="tablist" aria-orientation="horizontal">
        {ind && <i className="snav-ind" style={{ transform: `translate(${ind.x}px, ${ind.y}px)`, width: ind.w, height: ind.h }} aria-hidden="true" />}
        {SECTIONS.map((s) => (
          <a key={s.id} role="tab" data-s={s.id} aria-selected={s.id === active} href={hrefFor("research", { s: s.id })} data-testid={`section-${s.id}`} title={s.hint}
            onClick={(e) => { if (e.button === 0 && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onPick(s.id); } }}>
            <span className="snav-n mono">{s.n}</span>
            <span className="snav-t">{s.label}{ready[s.id] === "none" && <i className="snav-dot" title="Not available for this run" aria-label="not available for this run" />}</span>
            <span className="snav-h">{s.hint}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

function Body({ boot, runs }: { boot: Boot; runs: RunSummary[] }) {
  const [runId, setRunId] = useState<string>(() => preferredRun(runs, new URLSearchParams(window.location.search).get("run"))!.run_id);
  const [section, setSection] = useState<SectionId>(readSection);
  const [selected, setSelected] = useState<number | null>(readFrame);
  const main = useRef<HTMLElement>(null);
  const run = runs.find((r) => r.run_id === runId)!;
  const data = useRunData(boot.source, runId, run.has_report);

  useEffect(() => { setParams({ run: runId }); }, [runId]);
  useEffect(() => {
    const onPop = () => { setSection(readSection()); setSelected(readFrame()); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const pick = (s: SectionId) => {
    if (s === section) return;
    window.history.pushState(null, "", hrefFor("research", { s, f: selected ?? undefined }));
    setSection(s);
    main.current?.scrollTo({ top: 0, behavior: "auto" });
  };
  const select = useCallback((i: number) => { setSelected(i); setParams({ f: i }); }, []);
  const changeRun = (id: string) => { setRunId(id); setSelected(null); setParams({ run: id, f: null }); };

  const manifest = data.manifest.state === "ready" ? data.manifest.value : null;
  const ctx: ResearchCtx | null = useMemo(() => manifest && {
    source: boot.source, runs, run, manifest, validation: data.validation, report: data.report, h2h: data.h2h,
    meta: data.meta, grid: data.grid, rows: data.rows, selected, select, demo: boot.source.kind === "demo",
  }, [boot.source, runs, run, manifest, data, selected, select]);

  const vNone = data.validation.state === "none" ? "none" : "ok";
  const ready: Partial<Record<SectionId, "ok" | "none">> = {
    metrics: vNone, compare: vNone, errors: vNone,
    calibration: manifest?.has_variance && data.validation.state === "ready" ? "ok" : "none",
  };
  const demo = boot.source.kind === "demo";
  // The same monitor as the Console, so this header never keeps saying LIVE over a backend that stopped answering.
  const { down, check } = useBackendHealth(boot.source.kind === "live");
  const failed = data.manifest.state === "error";
  useEffect(() => { if (failed) check(); }, [failed, check]); // a failed load is a reason to look at the backend sooner
  const banner = down ? "Backend not responding" : `${boot.source.banner}${boot.note ? ` · ${boot.note}` : ""}`;

  return (
    <div className="rs" data-source={boot.source.kind} data-testid="research">
      <header className="top rs-top">
        <ProductNav view="research" />
        <div className="runsel">
          <label className="sr" htmlFor="rs-run">Run</label>
          <select id="rs-run" value={runId} onChange={(e) => changeRun(e.target.value)} data-testid="run-select">
            {runs.map((r) => <option key={r.run_id} value={r.run_id}>{r.run_id}</option>)}
          </select>
        </div>
        <span className="grow" />
        <span className="banner" data-kind={down ? "down" : boot.source.kind} data-testid="banner" title={banner} role="status">
          <span className="long">{banner}</span>
        </span>
      </header>
      <SectionNav active={section} onPick={pick} ready={ready} />
      <main className="rs-main" ref={main} tabIndex={-1}>
        {demo && (
          <div className="demo-strip" role="note" data-testid="demo-strip">
            <b>Demo data</b>
            <span>Every value is computed from a generated scene with naive stand-in predictors. None of it represents SatTSR performance.</span>
          </div>
        )}
        {!ctx ? (
          data.manifest.state === "error"
            ? <div className="veil err" role="alert" data-testid="run-error">Run {runId} could not be loaded ({data.manifest.message}).{boot.source.kind === "live" && !down && " The backend still passes its health check, so this is one failed request, not an outage."}</div>
            : <div className="rs-loading" role="status"><i className="spin" />Loading {runId}</div>
        ) : (
          <div className="rs-sec" key={`${section}/${runId}`} data-section={section}>
            {SECTIONS.find((s) => s.id === section)!.render(ctx)}
            <nav className="pager" aria-label="Next section">
              {(() => {
                const i = SECTIONS.findIndex((s) => s.id === section);
                const prev = SECTIONS[i - 1], next = SECTIONS[i + 1];
                return (<>
                  {prev ? <a href={hrefFor("research", { s: prev.id })} onClick={(e) => { e.preventDefault(); pick(prev.id); }}><span>Previous</span>{prev.label}</a> : <span />}
                  {next ? <a className="nx" href={hrefFor("research", { s: next.id })} onClick={(e) => { e.preventDefault(); pick(next.id); }}><span>Next</span>{next.label}</a> : <ConsoleLink run={runId} index={selected ?? 0}>Back to the Console</ConsoleLink>}
                </>);
              })()}
            </nav>
          </div>
        )}
      </main>
    </div>
  );
}

export function Research() {
  const [boot, setBoot] = useState<Boot | null>(null);
  const [runs, setRuns] = useState<RunSummary[] | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    bootSource().then(async (b) => {
      const r = await b.source.runs();
      if (!live) return;
      if (!r.length) { setFatal("No runs to display."); return; }
      setBoot(b); setRuns(r);
    }).catch((e) => live && setFatal(e instanceof Error ? e.message : String(e)));
    return () => { live = false; };
  }, []);
  if (fatal) return <div className="veil err rs-boot" role="alert">{fatal}</div>;
  if (!boot || !runs) return <div className="veil rs-boot" role="status"><i className="spin" />connecting</div>;
  return <Body boot={boot} runs={runs} />;
}

