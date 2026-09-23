import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Panel } from "./components/ui";
import { ConfidenceTab } from "./components/ConfidenceTab";
import { ErrorTab } from "./components/ErrorTab";
import { ExportPanel } from "./components/ExportPanel";
import { Footer } from "./components/Footer";
import { FramePlayer, type HoverPoint, type Series } from "./components/FramePlayer";
import { GeoMap } from "./components/GeoMap";
import { Header, type Mode } from "./components/Header";
import { Inspector, sensorName } from "./components/Inspector";
import { MetricsTab } from "./components/MetricsTab";
import { MonitorTab } from "./components/MonitorTab";
import { MotionTab } from "./components/MotionTab";
import { Overlay } from "./components/Overlay";
import { Sidebar } from "./components/Sidebar";
import { TabBar, type TabId } from "./components/TabBar";
import { Timeline } from "./components/Timeline";
import { useAmv } from "./hooks/useAmv";
import { useCanvasRecorder } from "./hooks/useCanvasRecorder";
import { useFields } from "./hooks/useFields";
import { useFrameMetadata } from "./hooks/useFrameMetadata";
import { useLayout } from "./hooks/useMediaQuery";
import { useTheme } from "./hooks/useTheme";
import {
  api, type HeadToHead, type Manifest, type ReportSummary, type RunSummary, type Validation,
} from "./lib/api";
import type { FieldKind } from "./lib/fields";
import type { BBox } from "./lib/geo";
import { DEFAULT_OVERLAY, type OverlayState } from "./lib/overlay";
import {
  DEFAULT_SPEED_INDEX, SPEEDS, clamp, frameIntervalMs, keyToAction, latestObservedAtOrBefore,
  type PlayerAction,
} from "./lib/playback";

/** Keys typed into these targets belong to the control, not the player. */
function ownsKeys(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target.isContentEditable) return true;
  if (target.getAttribute("role") === "tab") return key.startsWith("Arrow") || key === "Home" || key === "End";
  // Space/Enter activate a focused button; leave them to it.
  if (tag === "BUTTON" || tag === "A") return key === " " || key === "Enter";
  return false;
}

export function App() {
  const { choice: themeChoice, resolved: theme, cycle: cycleTheme } = useTheme();
  const layout = useLayout();

  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [runsLoaded, setRunsLoaded] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [headToHead, setHeadToHead] = useState<HeadToHead | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null);
  const [validationLoaded, setValidationLoaded] = useState(false);
  const [version, setVersion] = useState<string | null>(null);

  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(DEFAULT_SPEED_INDEX);
  const [series, setSeries] = useState<Series>("interpolated");
  const [hover, setHover] = useState<HoverPoint | null>(null);
  const [overlay, setOverlay] = useState<OverlayState>(DEFAULT_OVERLAY);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const recorder = useCanvasRecorder();
  const [inspecting, setInspecting] = useState(false);

  const [mode, setMode] = useState<Mode>("research");
  const [tab, setTab] = useState<TabId>("metrics");
  const [sensorFilter, setSensorFilter] = useState<string | null>(null);
  const [runsOpen, setRunsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const count = manifest?.frames.length ?? 0;
  const synthetic = useMemo(() => manifest?.frames.map((f) => f.synthetic) ?? [], [manifest]);
  // The frame on screen. Every panel describes this one, never the cursor behind it.
  const shown = series === "original" ? latestObservedAtOrBefore(synthetic, cursor) : cursor;
  const meta = useFrameMetadata(manifest?.run_id ?? null, shown, count);

  // Holdout ground truth: which frames have it, and the raw fields the overlay and
  // pixel inspector need. Fields are fetched only while one of those is in use.
  const truthIndices = useMemo(
    () => (validation ? new Set(validation.frames.map((f) => f.index)) : undefined),
    [validation],
  );
  const hasTruth = truthIndices?.has(shown) ?? false;
  const wantsVariance = Boolean(manifest?.has_variance) &&
    (overlay.kind === "variance" || tab === "confidence");
  const fieldKinds: FieldKind[] = [
    "model",
    ...(hasTruth ? (["truth"] satisfies FieldKind[]) : []),
    ...(hasTruth && inspecting ? (["farneback"] satisfies FieldKind[]) : []),
    ...(wantsVariance ? (["variance"] satisfies FieldKind[]) : []),
  ];
  const needFields = overlay.kind === "error" || overlay.kind === "variance" || inspecting
    || tab === "confidence";
  const playerFields = useFields(manifest?.run_id ?? null, shown, fieldKinds, needFields && !!manifest);
  const errorUnavailable = validationLoaded && !validation
    ? "Not a holdout run: no ground truth to compare with"
    : null;
  const varianceUnavailable = manifest && !manifest.has_variance
    ? "This run's model has no variance head"
    : null;

  // Flow arrows come from the same derived winds the Motion tab scores, so the
  // overlay and the validation can never disagree.
  const shownIsSynthetic = Boolean(manifest?.frames[shown]?.synthetic);
  const flowUnavailable = manifest && !shownIsSynthetic
    ? "Winds are derived for synthetic frames"
    : null;
  const amv = useAmv(manifest?.run_id ?? null, shown, overlay.kind === "flow" && shownIsSynthetic);
  const flowWinds = amv.data?.sets.find((s) => s.label === "model")?.winds ?? null;

  // ------------------------------------------------------------------ data loading

  useEffect(() => {
    api.health().then((h) => setVersion(h?.version ?? null));
    api.runs().then((list) => {
      const r = list ?? [];
      setRuns(r);
      setRunsLoaded(true);
      if (r.length) setRunId(r[0].run_id);
    });
  }, []);

  useEffect(() => {
    if (!runId) return;
    let live = true;
    setPlaying(false);
    setCursor(0);
    setHover(null);
    setManifest(null);
    setSummary(null);
    setHeadToHead(null);
    setValidation(null);
    setValidationLoaded(false);
    api.manifest(runId).then((m) => live && setManifest(m));
    api.validation(runId).then((v) => {
      if (!live) return;
      setValidation(v);
      setValidationLoaded(true);
      // The error overlay means nothing on a run without truth.
      if (!v) setOverlay((o) => (o.kind === "error" ? { ...o, kind: "none" } : o));
    });
    api.report(runId).then((r) => live && setSummary(r?.summary ?? null));
    api.headToHead(runId).then((h) => live && setHeadToHead(h));
    return () => {
      live = false;
    };
  }, [runId]);

  // --------------------------------------------------------------------- playback

  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = window.setInterval(() => {
      setCursor((c) => (c + 1) % count);
    }, frameIntervalMs(speedIndex));
    return () => window.clearInterval(timer);
  }, [playing, speedIndex, count]);

  const seek = useCallback(
    (index: number) => setCursor(clamp(index, 0, Math.max(0, count - 1))),
    [count],
  );

  const act = useCallback(
    (action: PlayerAction) => {
      if (count === 0) return;
      switch (action.kind) {
        case "toggle":
          setPlaying((p) => !p);
          break;
        case "step":
          setPlaying(false);
          setCursor((c) => clamp(c + action.delta, 0, count - 1));
          break;
        case "seek":
          setPlaying(false);
          setCursor(action.to === "first" ? 0 : count - 1);
          break;
        case "speed":
          setSpeedIndex((s) => clamp(s + action.delta, 0, SPEEDS.length - 1));
          break;
      }
    },
    [count],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (runsOpen || detailsOpen) return;
      if (ownsKeys(e.target, e.key)) return;
      const action = keyToAction(e.key);
      if (!action) return;
      e.preventDefault();
      act(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, runsOpen, detailsOpen]);

  // Recording plays the run through once and stops at the end, so the WebM holds
  // exactly one pass rather than however long the user waited before clicking stop.
  const recordingStop = useRef(false);
  useEffect(() => {
    if (!recorder.recording) return;
    if (cursor >= count - 1) {
      recordingStop.current = true;
      setPlaying(false);
      recorder.stop();
    }
  }, [recorder, cursor, count]);

  const toggleRecording = useCallback(() => {
    if (recorder.recording) {
      setPlaying(false);
      recorder.stop();
      return;
    }
    if (!canvasRef.current || !manifest) return;
    setCursor(0);
    if (recorder.start(canvasRef.current, `${manifest.run_id}.webm`)) setPlaying(true);
  }, [recorder, manifest]);

  // ------------------------------------------------------------------------ view

  const onMode = (m: Mode) => {
    setMode(m);
    setTab(m === "ops" ? "monitor" : "metrics");
  };

  const chooseRun = (id: string) => {
    setRunId(id);
    setRunsOpen(false);
  };

  const sidebar = (
    <Sidebar
      runs={runs}
      runId={runId}
      onRun={chooseRun}
      sensorFilter={sensorFilter}
      onSensorFilter={setSensorFilter}
      manifest={manifest}
      headToHead={headToHead}
      validation={validation}
    />
  );

  const inspector = manifest && (
    <Inspector
      key={`${manifest.run_id}-${layout}`}
      manifest={manifest}
      shown={shown}
      meta={meta.data}
      status={meta.status}
      collapsedByDefault={layout === "tablet"}
    />
  );

  const exportPanel = manifest && (
    <ExportPanel
      manifest={manifest}
      shown={shown}
      recording={recorder.recording}
      canRecord={recorder.supported}
      onRecord={toggleRecording}
    />
  );

  const geo = manifest && (
    <GeoMap
      bbox={(meta.data?.bbox as BBox | undefined) ?? null}
      subLon={meta.data?.subsatellite_lon ?? null}
      sensor={manifest.sensor}
      hover={hover}
      theme={theme}
    />
  );

  // The analysis tabs sit in the main column on desktop, so they rise beside the
  // inspector rail instead of leaving a gap under the viewer. On narrower layouts
  // the rail stacks first, and the tabs follow it.
  const analysis = (
    <section className="analysis" aria-label="Analysis">
      <TabBar active={tab} onChange={setTab} />
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="analysis__panel">
        {tab === "metrics" ? (
          <MetricsTab summary={summary} validation={validation} runId={manifest?.run_id ?? "run"} theme={theme} />
        ) : tab === "error" ? (
          manifest ? (
            <ErrorTab
              manifest={manifest}
              shown={shown}
              validation={validation}
              validationLoaded={validationLoaded}
              runs={runs}
              onRun={chooseRun}
              onSeek={(i) => {
                setPlaying(false);
                setSeries("interpolated");
                seek(i);
              }}
              bbox={(meta.data?.bbox as BBox | undefined) ?? null}
            />
          ) : null
        ) : tab === "confidence" ? (
          manifest ? (
            <ConfidenceTab
              manifest={manifest}
              shown={shown}
              validation={validation}
              runs={runs}
              onRun={chooseRun}
            />
          ) : null
        ) : tab === "motion" ? (
          manifest ? (
            <MotionTab
              manifest={manifest}
              shown={shown}
              bbox={(meta.data?.bbox as BBox | undefined) ?? null}
              theme={theme}
              onSeek={(i) => {
                setPlaying(false);
                setSeries("interpolated");
                seek(i);
              }}
            />
          ) : null
        ) : tab === "monitor" ? (
          <MonitorTab />
        ) : null}
      </div>
    </section>
  );

  return (
    <div className="app">
      <a className="skip-link" href="#main">Skip to player</a>

      <Header
        runs={runs}
        runId={runId}
        onRun={chooseRun}
        mode={mode}
        onMode={onMode}
        theme={themeChoice}
        onCycleTheme={cycleTheme}
        compact={layout === "mobile"}
        sensor={manifest ? sensorName(manifest.sensor) : null}
        onOpenRuns={() => setRunsOpen(true)}
        onOpenDetails={() => setDetailsOpen(true)}
      />

      <div className={`shell shell--${layout}`}>
        {layout === "desktop" && <aside className="shell__side" aria-label="Runs and filters">{sidebar}</aside>}
        {layout === "tablet" && (
          <details className="shell__side-collapsible panel">
            <summary className="focusable">Runs, filters &amp; stats</summary>
            {sidebar}
          </details>
        )}

        <main id="main" className="shell__main">
          {manifest ? (
            <FramePlayer
              manifest={manifest}
              cursor={cursor}
              shown={shown}
              playing={playing}
              speedIndex={speedIndex}
              series={series}
              meta={meta.data}
              metaLoading={meta.status === "loading"}
              hover={hover}
              canvasRef={canvasRef}
              overlay={overlay}
              onOverlay={setOverlay}
              errorUnavailable={errorUnavailable}
              varianceUnavailable={varianceUnavailable}
              flowUnavailable={flowUnavailable}
              winds={flowWinds}
              hasTruth={hasTruth}
              fields={playerFields.fields}
              fieldsLoading={playerFields.status === "loading"}
              inspecting={inspecting}
              onInspect={setInspecting}
              onTogglePlay={() => act({ kind: "toggle" })}
              onStep={(d) => act({ kind: "step", delta: d })}
              onSeek={(to) => act({ kind: "seek", to })}
              onSpeed={setSpeedIndex}
              onSeries={setSeries}
              onHover={setHover}
            >
              <Timeline
                manifest={manifest}
                cursor={cursor}
                compact={layout === "mobile"}
                truthIndices={truthIndices}
                onSeek={(i) => {
                  setPlaying(false);
                  seek(i);
                }}
                onAction={act}
                loadMeta={meta.load}
                peekMeta={meta.peek}
              />
            </FramePlayer>
          ) : (
            <Panel title="Frame player">
              <p className="muted">
                {!runsLoaded ? "Loading runs…" : runs.length === 0
                  ? "No runs found. Run sattsr infer first."
                  : "Loading run…"}
              </p>
            </Panel>
          )}
          {layout === "desktop" && analysis}
        </main>

        {layout !== "mobile" && manifest && (
          <aside className="shell__inspector" aria-label="Frame details">
            {inspector}
            {geo}
            {exportPanel}
          </aside>
        )}
      </div>

      {layout !== "desktop" && analysis}

      <Footer version={version} manifest={manifest} />

      {layout === "mobile" && (
        <>
          <Overlay open={runsOpen} onClose={() => setRunsOpen(false)} title="Runs & filters" variant="drawer">
            {sidebar}
          </Overlay>
          <Overlay open={detailsOpen} onClose={() => setDetailsOpen(false)} title="Frame details" variant="modal">
            {inspector}
            {geo}
            {exportPanel}
          </Overlay>
        </>
      )}
    </div>
  );
}
