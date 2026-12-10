import { useCallback, useEffect, useMemo, useState } from "react";
import { bootSource } from "./api/boot";
import type { RunSource } from "./api/source";
import type { FrameMetadata, Manifest, RunSummary, Validation } from "./api/types";
import { modeBlock, type Block, type Mode, MODES } from "./domain/availability";
import type { Rect } from "./domain/field";
import { BASE_FRAME_MS, neighbour, SPEEDS, stepIndex } from "./domain/time";
import type { FitMode } from "./domain/view";
import { Inspector, type CompareOpts } from "./console/Inspector";
import { ModeRail } from "./console/ModeRail";
import { Timeline, type TLFrame } from "./console/Timeline";
import { useLayers, type ErrorOpts } from "./console/useLayers";
import { Viewport, type Tool } from "./console/Viewport";
import { ProductNav } from "./shell/ProductNav";
import { setParams } from "./shell/router";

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
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [meta, setMeta] = useState<FrameMetadata | null>(null);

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
  const [fatal, setFatal] = useState<string | null>(null);

  // ── boot: live backend when reachable, otherwise the labelled demo ──
  useEffect(() => {
    (async () => {
      const boot = await bootSource();
      const s: RunSource = boot.source;
      if (boot.note) setBootNote(boot.note);
      try {
        const r = await s.runs();
        setRuns(r); setSource(s);
        const pick = r.find((x) => x.run_id === initial.run) ?? r[0];
        if (pick) setRunId(pick.run_id); else setFatal("No runs to display.");
      } catch (e) { setFatal(e instanceof Error ? e.message : String(e)); }
    })();
  }, []);

  // ── run ──
  useEffect(() => {
    if (!source || !runId) return;
    let live = true;
    setManifest(null); setValidation(null); setRegion(null);
    (async () => {
      try {
        const m = await source.manifest(runId);
        // Only holdout runs have a validation file; asking a plain run would be a guaranteed 404.
        const v = m.holdout ? await source.validation(runId).catch(() => null) : null;
        if (!live) return;
        setManifest(m); setValidation(v);
        const want = initial.f ?? (m.frames.findIndex((x) => x.synthetic));
        setIdx(Math.min(m.frames.length - 1, Math.max(0, want)));
        initial.f = null;
      } catch (e) { if (live) setFatal(e instanceof Error ? e.message : String(e)); }
    })();
    return () => { live = false; };
  }, [source, runId]);

  const truthIndexes = useMemo(() => (validation ? new Set(validation.frames.map((f) => f.index)) : null), [validation]);
  const frame = manifest?.frames[idx];

  useEffect(() => {
    if (!source || !runId || !manifest) return;
    let live = true;
    source.metadata(runId, idx).then((m) => live && setMeta(m)).catch(() => live && setMeta(null));
    return () => { live = false; };
  }, [source, runId, manifest, idx]);

  const blocks = useMemo(() => {
    const out = {} as Record<Mode, Block>;
    for (const m of MODES) {
      out[m.id] = manifest && frame
        ? modeBlock(m.id, { holdout: !!manifest.holdout, hasVariance: !!manifest.has_variance, frameSynthetic: frame.synthetic, truthIndexes, frameIndex: idx })
        : { ok: true };
    }
    return out;
  }, [manifest, frame, truthIndexes, idx]);

  const block = blocks[mode];
  const effective: Mode = block.ok ? mode : "observe";
  const L = useLayers(manifest ? source : null, runId, idx, frame?.synthetic ?? false, effective, err);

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

  useEffect(() => {
    if (!playing || tlFrames.length < 2) return;
    const id = window.setTimeout(() => step(1), BASE_FRAME_MS / speed);
    return () => window.clearTimeout(id);
  }, [playing, idx, speed, step, tlFrames.length]);

  // ── keyboard ──
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea")) return;
      if (e.key === " " && !t.closest("button, a")) { e.preventDefault(); setPlaying((p) => !p); }
      else if (e.key === "ArrowLeft" && !t.closest("[role=slider]")) { e.shiftKey ? jumpObserved(-1) : step(-1); }
      else if (e.key === "ArrowRight" && !t.closest("[role=slider]")) { e.shiftKey ? jumpObserved(1) : step(1); }
      else if (e.key.toLowerCase() === "f" && !e.metaKey && !e.ctrlKey) setFit((m) => (m === "fit" ? "fill" : "fit"));
      else if (e.key >= "1" && e.key <= String(MODES.length)) setMode(MODES[Number(e.key) - 1].id);
      else if (e.key === "Escape") setInspOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, jumpObserved]);

  const readable = useMemo(() => ({ model: L.fields.model, truth: L.fields.truth, baseline: L.fields.farneback, ...L.readable }), [L.fields, L.readable]);
  const changeMode = (m: Mode) => { setMode(m); if (m !== "error") setTool("pan"); };

  if (fatal) return <div className="veil err" style={{ position: "fixed", inset: 0 }} role="alert">{fatal}</div>;
  if (!source || !manifest || !frame) return <div className="veil" style={{ position: "fixed", inset: 0 }} role="status"><i className="spin" />connecting</div>;

  const layersForView = L.layers;
  const arrangement = effective === "compare" ? cmp.arrangement : "single";
  const banner = source.kind === "demo" ? `${source.banner}${bootNote ? ` · ${bootNote}` : ""}` : source.banner;

  return (
    <div className="app" data-source={source.kind} data-mode={effective}>
      <header className="top">
        <ProductNav view="console" />
        <div className="runsel">
          <label className="sr" htmlFor="run">Run</label>
          <select id="run" value={runId ?? ""} onChange={(e) => { setRunId(e.target.value); setParams({ run: e.target.value, f: null }); }} data-testid="run-select">
            {runs.map((r) => <option key={r.run_id} value={r.run_id}>{r.run_id}</option>)}
          </select>
        </div>
        <span className="grow" />
        <span className="banner" data-kind={source.kind} data-testid="banner" title={banner}>
          <span className="short">{source.kind === "demo" ? "DEMO · not real data" : "LIVE"}</span><span className="long">{banner}</span>
        </span>
      </header>

      <ModeRail mode={mode} blocks={blocks} onMode={changeMode} onDetails={() => setInspOpen((o) => !o)} detailsOpen={inspOpen} />

      <main className="stage" data-testid="stage">
        <Viewport
          layers={layersForView} arrangement={arrangement} aId={cmp.a} bId={cmp.b}
          fit={fit} onFit={setFit} grid={grid} onGrid={setGrid} bbox={meta?.bbox ?? null} scale={L.scale}
          readable={readable} tool={tool} onTool={setTool} allowRegion={effective === "error"} region={region} onRegion={setRegion}
          resetKey={`${runId}`} busy={L.busy && L.layers.length === 0} error={L.status === "error" ? L.message : undefined}
        />
        {!block.ok && (
          <div className="blocked" role="note" data-testid="blocked-notice">
            <div><b>{MODES.find((m) => m.id === mode)?.label} isn't available for this frame</b>{block.reason}</div>
          </div>
        )}
      </main>

      <Inspector
        mode={mode} block={block} source={source} manifest={manifest} index={idx} meta={meta}
        fields={L.fields} region={region} onClearRegion={() => setRegion(null)}
        err={err} onErr={setErr} cmp={cmp} onCmp={setCmp} onJump={setIdx}
        open={inspOpen} onClose={() => setInspOpen(false)}
      />

      <section className="time" aria-label="Timeline">
        <Timeline frames={tlFrames} current={idx} onSeek={(i) => { setIdx(i); }}
          playing={playing} onPlay={setPlaying} speed={speed} onSpeed={setSpeed}
          onStep={step} onJump={jumpObserved} filter={filter} onFilter={setFilter} demo={source.kind === "demo"} />
      </section>
    </div>
  );
}

void SPEEDS;
