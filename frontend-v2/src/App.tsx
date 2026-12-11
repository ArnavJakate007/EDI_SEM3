import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { bootSource } from "./api/boot";
import { ApiError } from "./api/live";
import type { RunSource } from "./api/source";
import type { FrameMetadata, Manifest, RunSummary, Validation } from "./api/types";
import { modeBlock, type Block, type Mode, MODES } from "./domain/availability";
import type { Rect } from "./domain/field";
import { BASE_FRAME_MS, neighbour, SPEEDS, stepIndex, utcLabel } from "./domain/time";
import type { FitMode } from "./domain/view";
import { Inspector, type CompareOpts } from "./console/Inspector";
import { ModeRail } from "./console/ModeRail";
import { Timeline, type TLFrame } from "./console/Timeline";
import { Recovery, type Failure } from "./console/Recovery";
import { useLayers, type ErrorOpts, type Target } from "./console/useLayers";
import { useMetadata } from "./console/useMetadata";
import { Viewport, type StageStatus, type Tool } from "./console/Viewport";
import { ProductNav } from "./shell/ProductNav";
import { setParams } from "./shell/router";
import { backendHealth, useBackendHealth } from "./shell/useBackendHealth";

function readInitial() {
  const q = new URLSearchParams(window.location.search);
  return {
    source: q.get("source"), run: q.get("run"), f: q.get("f") ? Number(q.get("f")) : null as number | null,
    mode: (MODES.find((m) => m.id === q.get("mode"))?.id ?? "observe") as Mode,
    fit: (q.get("fit") === "fill" ? "fill" : "fit") as FitMode, grid: q.get("grid") !== "0",
    insp: q.get("insp") === "1", filter: q.get("filter") === "observed" ? "observed" : "all",
    play: q.get("play") === "1",
  };
}
// Read when the Console mounts, so arriving from the Research view ("open frame 12 in the Console") is honoured.
let initial = readInitial();

export function App() {
  useState(() => { initial = readInitial(); return 0; });
  const [source, setSource] = useState<RunSource | null>(null);
  const [bootNote, setBootNote] = useState<string>("");
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runId, setRunId] = useState<string | null>(null);
  // The manifest is stored with the run it was asked for, so one run's frames are never read under another's id.
  const [loaded, setLoaded] = useState<{ runId: string; manifest: Manifest; validation: Validation | null } | null>(null);
  const manifest = loaded && loaded.runId === runId ? loaded.manifest : null;
  const validation = manifest ? loaded!.validation : null;

  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [playing, setPlaying] = useState(initial.play);
  const [speed, setSpeed] = useState<number>(1);
  const [filter, setFilter] = useState<"all" | "observed">(initial.filter as "all" | "observed");
  const [fit, setFit] = useState<FitMode>(initial.fit);
  const [grid, setGrid] = useState(initial.grid);
  const [tool, setTool] = useState<Tool>("pan");
  const [region, setRegion] = useState<Rect | null>(null);
  const [err, setErr] = useState<ErrorOpts>({ pred: "model", signed: false });
  const [cmp, setCmp] = useState<CompareOpts>({ arrangement: "swipe", a: "truth", b: "model" });
  const [inspOpen, setInspOpen] = useState(initial.insp);
  const [inspCollapsed, setInspCollapsed] = useState(false); // the docked panel on wide screens; open by default
  const [failure, setFailure] = useState<Failure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [stalled, setStalled] = useState<number | null>(null); // frame that stopped playback by failing to load

  /** A failed load is either a backend that stopped answering or a request it could not serve; ask which. */
  const fail = useCallback(async (what: Failure["what"], e: unknown, s: RunSource | null) => {
    const live = s?.kind === "live";
    // One missed health check is not an outage: this waits for the confirming one before saying so.
    const connection = live && !(await backendHealth.confirm());
    const timeout = e instanceof ApiError && e.kind === "timeout";
    setFailure({ what, live, connection, timeout, detail: e instanceof Error ? e.message : String(e) });
  }, []);

  // ── boot: live backend when reachable, otherwise the labelled demo ──
  useEffect(() => {
    if (source) return;
    (async () => {
      const boot = await bootSource();
      const s: RunSource = boot.source;
      if (boot.note) setBootNote(boot.note);
      try {
        const r = await s.runs();
        setRuns(r); setSource(s);
        const pick = r.find((x) => x.run_id === initial.run) ?? r[0];
        if (pick) setRunId(pick.run_id); else setFailure({ what: "empty", live: s.kind === "live", connection: false, timeout: false, detail: "The run list is empty." });
      } catch (e) { fail("runs", e, s); }
    })();
  }, [attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── run ──
  useEffect(() => {
    if (!source || !runId) return;
    let live = true;
    setLoaded(null); setRegion(null);
    (async () => {
      try {
        const m = await source.manifest(runId);
        // Only holdout runs have a validation file; asking a plain run would be a guaranteed 404.
        const v = m.holdout ? await source.validation(runId).catch(() => null) : null;
        if (!live) return;
        setLoaded({ runId, manifest: m, validation: v });
        const want = initial.f ?? (m.frames.findIndex((x) => x.synthetic));
        setIdx(Math.min(m.frames.length - 1, Math.max(0, want)));
        initial.f = null;
      } catch (e) { if (live) fail("run", e, source); }
    })();
    return () => { live = false; };
  }, [source, runId, attempt, fail]);

  const truthIndexes = useMemo(() => (validation ? new Set(validation.frames.map((f) => f.index)) : null), [validation]);
  const frame = manifest?.frames[idx];

  const blockFor = useCallback((m: Mode, index: number): Block => {
    const f = manifest?.frames[index];
    if (!manifest || !f) return { ok: true };
    return modeBlock(m, { holdout: !!manifest.holdout, hasVariance: !!manifest.has_variance, frameSynthetic: f.synthetic, truthIndexes, frameIndex: index });
  }, [manifest, truthIndexes]);
  const blocks = useMemo(() => Object.fromEntries(MODES.map((m) => [m.id, blockFor(m.id, idx)])) as Record<Mode, Block>, [blockFor, idx]);

  const block = blocks[mode];
  const effective: Mode = block.ok ? mode : "observe";

  // ── timeline ──
  const tlFrames: TLFrame[] = useMemo(
    () => (manifest ? manifest.frames.filter((f) => filter === "all" || !f.synthetic).map((f) => ({ index: f.index, ms: Date.parse(f.timestamp), synthetic: f.synthetic, hasTruth: !!truthIndexes?.has(f.index) })) : []),
    [manifest, filter, truthIndexes],
  );
  useEffect(() => { // if the filter hides the current frame, move to the nearest visible one
    if (tlFrames.length && !tlFrames.some((f) => f.index === idx)) {
      const next = tlFrames.reduce((a, b) => (Math.abs(b.index - idx) < Math.abs(a.index - idx) ? b : a));
      setIdx(next.index);
    }
  }, [tlFrames, idx]);

  // ── the frame on screen, and during playback the one after it ──
  const target = (index: number): Target | null => {
    const f = manifest?.frames[index];
    return f ? { index, synthetic: f.synthetic, mode: blockFor(mode, index).ok ? mode : "observe" } : null;
  };
  const position = tlFrames.findIndex((f) => f.index === idx);
  const upcoming = playing && tlFrames.length > 1 ? tlFrames[stepIndex(Math.max(0, position), tlFrames.length, 1, true)].index : null;
  const L = useLayers(manifest ? source : null, runId, target(idx), upcoming === null ? null : target(upcoming), err);
  const M = useMetadata(manifest ? source : null, runId, idx, upcoming);
  const health = useBackendHealth(source?.kind === "live");
  const checkHealth = health.check;
  const missing = Object.keys(L.failed).join();
  useEffect(() => { // any failed load is a reason to look at the backend sooner than the next scheduled check
    if (source?.kind === "live" && (L.error || L.nextError || M.error || missing)) checkHealth();
  }, [source, L.error, L.nextError, M.error, missing, checkHealth]);

  const step = useCallback((d: -1 | 1) => {
    const pos = tlFrames.findIndex((f) => f.index === idx);
    const n = stepIndex(pos < 0 ? 0 : pos, tlFrames.length, d, true);
    if (tlFrames[n]) setIdx(tlFrames[n].index);
  }, [tlFrames, idx]);
  const jumpObserved = useCallback((d: -1 | 1) => {
    if (!manifest) return;
    const n = neighbour(manifest.frames.map((f) => ({ t: f.index, synthetic: f.synthetic })), idx, d, false);
    if (n !== null) setIdx(n);
  }, [manifest, idx]);

  // Playback moves on only when this frame has been on screen for its time AND the next one is ready to replace it.
  const shownAt = useRef(0);
  useEffect(() => { if (L.fresh) shownAt.current = performance.now(); }, [L.fresh, idx]);
  useEffect(() => {
    if (!playing || tlFrames.length < 2) return;
    if (L.error) { setPlaying(false); return; }
    if (L.nextError && upcoming !== null) { setStalled(upcoming); setPlaying(false); return; }
    if (!L.fresh || !L.nextReady) return;
    const wait = Math.max(0, BASE_FRAME_MS / speed - (performance.now() - shownAt.current));
    const id = window.setTimeout(() => step(1), wait);
    return () => window.clearTimeout(id);
  }, [playing, idx, speed, step, tlFrames.length, upcoming, L.fresh, L.nextReady, L.error, L.nextError]);
  useEffect(() => setStalled(null), [idx, runId, mode]);

  /** Starting playback is also a new attempt at a frame that failed. */
  const play = (p: boolean) => {
    if (p) { setStalled(null); if (L.error) L.retry(); }
    setPlaying(p);
  };
  const togglePlay = useRef(() => {});
  togglePlay.current = () => play(!playing);

  // ── keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea")) return;
      if (e.key === " " && !t.closest("button, a")) { e.preventDefault(); togglePlay.current(); }
      else if (e.key === "ArrowLeft" && !t.closest("[role=slider]")) { e.shiftKey ? jumpObserved(-1) : step(-1); }
      else if (e.key === "ArrowRight" && !t.closest("[role=slider]")) { e.shiftKey ? jumpObserved(1) : step(1); }
      else if (e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey) setFit((m) => (m === "fit" ? "fill" : "fit"));
      else if (e.key >= "1" && e.key <= String(MODES.length)) setMode(MODES[Number(e.key) - 1].id);
      else if (e.key === "Escape") setInspOpen(false);
      else if (e.key.toLowerCase() === "i" && !e.metaKey && !e.ctrlKey && !e.altKey) setInspCollapsed((c) => !c);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, jumpObserved]);

  const readable = useMemo(() => ({ model: L.fields.model, truth: L.fields.truth, baseline: L.fields.farneback, ...L.readable }), [L.fields, L.readable]);
  const changeMode = (m: Mode) => { setMode(m); if (m !== "error") setTool("pan"); };

  // The grid and coordinates belong to the run, so they stay up while a frame's own metadata is still on its way.
  const grids = useRef<{ runId: string; bbox: FrameMetadata["bbox"] } | null>(null);
  if (M.meta && runId) grids.current = { runId, bbox: M.meta.bbox };

  const pickRun = (id: string) => { setFailure(null); setStalled(null); setRunId(id); setParams({ run: id, f: null }); };
  /** If the backend was marked as not responding, ask it now, so a successful retry does not load under that label. */
  const retryLoad = async () => {
    if (backendHealth.down) await backendHealth.confirm();
    setFailure(null);
    setAttempt((a) => a + 1);
  };
  if (failure) {
    return <Recovery failure={failure} runs={runs} runId={runId} onRetry={retryLoad} onPickRun={pickRun} />;
  }
  if (!source || !manifest || !frame) return <div className="veil app-veil" style={{ position: "fixed", inset: 0 }} role="status"><i className="spin" />connecting</div>;

  const layersForView = L.layers;
  const arrangement = effective === "compare" ? cmp.arrangement : "single";
  const banner = health.down ? "Backend not responding" : source.kind === "demo" ? `${source.banner}${bootNote ? ` · ${bootNote}` : ""}` : source.banner;

  /** "frame 6 · 01:15Z", counted the way the timeline counts. */
  const frameName = (index: number) => {
    const at = tlFrames.findIndex((f) => f.index === index);
    return `frame ${(at >= 0 ? at : index) + 1} · ${utcLabel(Date.parse(manifest.frames[index].timestamp))}`;
  };
  let status: StageStatus | undefined;
  if (L.error) status = { kind: "failed", text: `Could not load ${frameName(idx)}`, detail: L.error, onRetry: L.retry };
  else if (!L.fresh && L.shownIndex === null) status = { kind: "loading", text: `Loading ${frameName(idx)}` };
  else if (!L.fresh && L.shownIndex !== idx) status = { kind: "stale", text: `Loading ${frameName(idx)}`, detail: `The dimmed picture is still ${frameName(L.shownIndex!)}.` };
  else if (!L.fresh) status = { kind: "stale", text: `Loading this view of ${frameName(idx)}` };
  else if (playing && !L.nextReady && upcoming !== null) status = { kind: "buffering", text: `Buffering ${frameName(upcoming)}` };
  else if (stalled !== null) status = { kind: "stopped", text: `Playback stopped: ${frameName(stalled)} could not be loaded.`, onRetry: () => play(true) };

  return (
    <div className="app" data-insp={inspCollapsed ? "collapsed" : "open"} data-source={source.kind} data-mode={effective} data-frame={idx} data-fresh={L.fresh}>
      <header className="top">
        <ProductNav view="console" />
        <div className="runsel">
          <label className="sr" htmlFor="run">Run</label>
          <select id="run" value={runId ?? ""} onChange={(e) => pickRun(e.target.value)} data-testid="run-select">
            {runs.map((r) => <option key={r.run_id} value={r.run_id}>{r.run_id}</option>)}
          </select>
        </div>
        <span className="grow" />
        <span className="banner" data-kind={health.down ? "down" : source.kind} data-testid="banner" title={banner} role="status">
          <span className="short">{health.down ? "NOT RESPONDING" : source.kind === "demo" ? "DEMO · not real data" : "LIVE"}</span><span className="long">{banner}</span>
        </span>
      </header>

      <ModeRail mode={mode} blocks={blocks} onMode={changeMode} onDetails={() => setInspOpen((o) => !o)} detailsOpen={inspOpen} />

      <main className="stage" data-testid="stage">
        <Viewport
          layers={layersForView} arrangement={arrangement} aId={cmp.a} bId={cmp.b}
          fit={fit} onFit={setFit} grid={grid} onGrid={setGrid} bbox={grids.current?.runId === runId ? grids.current.bbox : null} scale={L.scale}
          readable={readable} tool={tool} onTool={setTool} allowRegion={effective === "error"} region={region} onRegion={setRegion}
          resetKey={runId ?? ""} status={status} onRetryLayer={L.retryPart} retrying={L.retrying}
          blocked={block.ok ? undefined : { title: `${MODES.find((m) => m.id === mode)?.label} unavailable`, reason: block.reason, short: block.short }}
        />
      </main>

      <Inspector
        mode={mode} block={block} source={source} manifest={manifest} index={idx} meta={M.meta} metaError={M.error} onRetryMeta={M.retry} fresh={L.fresh}
        view={effective === "compare" || effective === "error" || effective === "sigma" ? effective : "frame"} scale={L.scale}
        validation={validation} hasReport={!!runs.find((r) => r.run_id === manifest.run_id)?.has_report}
        fields={L.fields} failed={L.failed} onRetryLayer={L.retryPart} retrying={L.retrying} region={region} onClearRegion={() => setRegion(null)}
        err={err} onErr={setErr} cmp={cmp} onCmp={setCmp} onJump={setIdx}
        open={inspOpen} onClose={() => setInspOpen(false)} collapsed={inspCollapsed} onCollapse={() => setInspCollapsed((c) => !c)}
      />

      <section className="time" aria-label="Timeline">
        <Timeline frames={tlFrames} current={idx} onSeek={(i) => { setIdx(i); }}
          playing={playing} onPlay={play} speed={speed} onSpeed={setSpeed}
          onStep={step} onJump={jumpObserved} filter={filter} onFilter={setFilter} demo={source.kind === "demo"}
          awaiting={status?.kind === "buffering" ? upcoming : null} />
      </section>
    </div>
  );
}

void SPEEDS;
