import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { BrutalButton, BrutalPanel, cx } from "./components/brutal";
import { ConfidenceTab } from "./components/ConfidenceTab";
import { ErrorTab } from "./components/ErrorTab";
import { ExportPanel } from "./components/ExportPanel";
import { Footer } from "./components/Footer";
import { FramePlayer, type HoverPoint, type Series } from "./components/FramePlayer";
import { GeoMap } from "./components/GeoMap";
import { Header, type Mode } from "./components/Header";
import { ImpactLedger } from "./components/ImpactLedger";
import { InPageLink } from "./components/InPageLink";
import { StormBrief, StormBriefLoading } from "./components/StormBrief";
import { Inspector } from "./components/Inspector";
import { MetricsTab } from "./components/MetricsTab";
import { MonitorTab } from "./components/MonitorTab";
import { MotionTab } from "./components/MotionTab";
import { Overlay } from "./components/Overlay";
import { Sidebar } from "./components/Sidebar";
import { TABS, TabBar, type TabId } from "./components/TabBar";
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

import { Icon } from "./components/Icon";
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
  // The run on screen lives in the URL (#/dashboard?run=insat-cyclone-fani): a link
  // opens it, a reload keeps it, and the address bar always names what is shown.
  // With no run named, or one that does not exist, the newest opens.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedRun = searchParams.get("run");
  // Every write goes through updateParams, which edits the latest params rather than
  // the ones this render saw, so two writes in one tick (the run and the frame) do
  // not drop each other. Replaced, never pushed: Back leaves the dashboard instead of
  // stepping back through frames and tabs.
  const latestParams = useRef(searchParams);
  useEffect(() => {
    latestParams.current = searchParams;
  }, [searchParams]);
  const updateParams = useCallback((edit: (params: URLSearchParams) => void) => {
    const next = new URLSearchParams(latestParams.current);
    edit(next);
    if (next.toString() === latestParams.current.toString()) return;
    latestParams.current = next;
    setSearchParams(next, { replace: true });
  }, [setSearchParams]);
  // The open tab is in the URL too (?tab=motion), so a shared link opens on it.
  // Metrics, the default, is left out.
  const tabParam = searchParams.get("tab");
  const tab: TabId = TABS.some((t) => t.id === tabParam) ? (tabParam as TabId) : "metrics";
  const setTab = useCallback((next: TabId) => updateParams((params) => {
    if (next === "metrics") params.delete("tab");
    else params.set("tab", next);
  }), [updateParams]);
  // And the frame (?frame=12, counted from 1), applied once the run's manifest says
  // how many frames there are.
  const pendingFrame = useRef<number | null>(null);
  const runSummary = runs.find((r) => r.run_id === linkedRun) ?? runs[0] ?? null;
  const runId = runSummary?.run_id ?? null;
  // Fetch only what the run has: the summary says which files exist, so a run
  // without a report or a holdout never asks for one (each miss is a console 404).
  const hasReport = runSummary?.has_report ?? true;
  const hasValidation = runSummary?.has_validation ?? true;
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

  const [mode, setMode] = useState<Mode>(() => (tab === "monitor" ? "ops" : "research"));
  const [sensorFilter, setSensorFilter] = useState<string | null>(null);
  const [runsOpen, setRunsOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  // The inspector follows the layout (open on a desktop, closed on a tablet) until
  // the rail button says otherwise; from then on that choice holds.
  const [inspectorPref, setInspectorPref] = useState<boolean | null>(null);
  const inspectorOpen = inspectorPref ?? layout === "desktop";
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [focus, setFocus] = useState(false);
  const [showTrack, setShowTrack] = useState(true);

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
    // Farneback is fetched only when something needs it: the pixel inspector or an
    // active advantage map on a frame that has held-out truth.
    ...(hasTruth && (inspecting || overlay.kind === "advantage") ? (["farneback"] satisfies FieldKind[]) : []),
    ...(wantsVariance ? (["variance"] satisfies FieldKind[]) : []),
  ];
  const needFields = overlay.kind === "error" || overlay.kind === "variance" || overlay.kind === "advantage"
    || inspecting || tab === "confidence";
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
      setRuns(list ?? []);
      setRunsLoaded(true);
    });
  }, []);

  // Keep the address bar naming the run on screen, including when the link named
  // none or one that no longer exists. Replaced, not pushed: Back leaves the page.
  useEffect(() => {
    if (!runId || linkedRun === runId) return;
    updateParams((params) => params.set("run", runId));
  }, [runId, linkedRun, updateParams]);

  useEffect(() => {
    if (!runId) return;
    let live = true;
    const linked = Number(latestParams.current.get("frame"));
    pendingFrame.current = Number.isInteger(linked) && linked >= 1 ? linked : null;
    setPlaying(false);
    setCursor(0);
    setHover(null);
    setManifest(null);
    setSummary(null);
    setHeadToHead(null);
    setValidation(null);
    setValidationLoaded(false);
    api.manifest(runId).then((m) => {
      if (!live) return;
      setManifest(m);
      const want = pendingFrame.current;
      pendingFrame.current = null;
      if (m && want !== null) setCursor(clamp(want - 1, 0, m.frames.length - 1));
    });
    const onValidation = (v: Validation | null) => {
      if (!live) return;
      setValidation(v);
      setValidationLoaded(true);
      // The error overlay means nothing on a run without truth.
      if (!v) setOverlay((o) => (o.kind === "error" || o.kind === "advantage" ? { ...o, kind: "none" } : o));
    };
    if (hasValidation) api.validation(runId).then(onValidation);
    else onValidation(null);
    if (hasReport) {
      // An older report has no head-to-head breakdown; ask for it only if it does.
      api.report(runId).then((r) => {
        if (!live) return;
        setSummary(r?.summary ?? null);
        if (r?.head_to_head) api.headToHead(runId).then((h) => live && setHeadToHead(h));
      });
    }
    return () => {
      live = false;
    };
  }, [runId, hasReport, hasValidation]);

  // Write the frame back once it settles: never during playback, and after a short
  // pause while scrubbing, because browsers throttle a page that replaces its URL
  // dozens of times a second.
  useEffect(() => {
    if (!manifest || playing) return;
    const timer = window.setTimeout(() => updateParams((params) => {
      if (cursor === 0) params.delete("frame");
      else params.set("frame", String(cursor + 1));
    }), 250);
    return () => window.clearTimeout(timer);
  }, [manifest, playing, cursor, updateParams]);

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
      if (runsOpen || detailsOpen || exportOpen) return;
      if (e.key === "Escape") {                       // Escape leaves focus mode too
        if (focus) {
          e.preventDefault();
          setFocus(false);
        }
        return;
      }
      if (ownsKeys(e.target, e.key)) return;
      if (e.key === "f" || e.key === "F") {          // focus mode: stage + ribbon only
        e.preventDefault();
        setFocus((f) => !f);
        return;
      }
      const action = keyToAction(e.key);
      if (!action) return;
      e.preventDefault();
      act(action);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [act, runsOpen, detailsOpen, exportOpen, focus]);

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
    updateParams((params) => {
      params.set("run", id);
      if (id !== runId) params.delete("frame");      // a new run opens at its first frame
    });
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

  const panelContent = (
    <>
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
    </>
  );

  const analysis = (
    <section className={cx("analysis", !drawerOpen && "analysis--collapsed")} aria-label="Analysis">
      <div className="analysis__bar">
        <TabBar active={tab} onChange={(t) => { setTab(t); setDrawerOpen(true); }} />
        <BrutalButton
          size="sm" className="analysis__toggle" aria-expanded={drawerOpen} aria-controls={`panel-${tab}`}
          onClick={() => setDrawerOpen((o) => !o)}
        >
          <Icon name={drawerOpen ? "collapse" : "expand"} />{drawerOpen ? "Collapse" : "Expand"}
        </BrutalButton>
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="analysis__panel" hidden={!drawerOpen}>
        {panelContent}
      </div>
    </section>
  );

  const showInspector = layout !== "mobile" && !focus && inspectorOpen && manifest;

  // The results and the storm brief lead on a wide screen; on a phone the frames
  // come first and the figures follow them. Each block holds its loaded shape
  // while data arrives, and nothing below the first block renders until the run
  // list says what this run has, so nothing on screen is pushed down later.
  const stacked = layout === "mobile";
  const ledger = !focus && (!runsLoaded || runId) && (
    <ImpactLedger
      manifest={manifest}
      headToHead={headToHead}
      validation={validation}
      validationLoaded={validationLoaded}
      status={runsLoaded ? "Loading run…" : "Loading runs…"}
    />
  );
  const storm = focus ? null : manifest?.event ? (
    <StormBrief
      event={manifest.event}
      timestamp={manifest.frames[shown]?.timestamp}
    />
  ) : !manifest && runSummary?.event ? (
    <StormBriefLoading name={runSummary.event.name} />
  ) : null;

  return (
    <div className={cx("app", focus && "app--focus")}>
      <InPageLink className="skip-link" targetId="main">Skip to player</InPageLink>

      <Header
        runs={runs}
        runId={runId}
        onRun={chooseRun}
        mode={mode}
        onMode={onMode}
        theme={themeChoice}
        onCycleTheme={cycleTheme}
        compact={layout === "mobile"}
        onOpenRuns={() => setRunsOpen(true)}
        onOpenDetails={() => setDetailsOpen(true)}
      />

      {!stacked && ledger}
      {!stacked && runsLoaded && storm}

      {(runsLoaded || stacked) && (
      <div className={cx(`shell shell--${layout}`, !showInspector && "shell--no-inspector")}>
        {layout !== "mobile" && !focus && (
          <nav className="rail" aria-label="Workspace tools">
            <BrutalButton size="sm" className="rail__btn" onClick={() => setRunsOpen(true)} aria-haspopup="dialog" title="Runs, sensor filter and run statistics">
              <Icon name="runs" /><span className="rail__label">Runs</span>
            </BrutalButton>
            <BrutalButton size="sm" className="rail__btn" pressed={inspectorOpen} onClick={() => setInspectorPref(!inspectorOpen)} title="Frame inspector, map and run details">
              <Icon name="frame" /><span className="rail__label">Frame</span>
            </BrutalButton>
            <BrutalButton size="sm" className="rail__btn" onClick={() => setExportOpen(true)} aria-haspopup="dialog" disabled={!manifest} title="Export frames, run and animations">
              <Icon name="download" /><span className="rail__label">Export</span>
            </BrutalButton>
            <BrutalButton size="sm" className="rail__btn" onClick={() => { setTab("monitor"); setDrawerOpen(true); }} title="System monitor">
              <Icon name="monitor" /><span className="rail__label">Monitor</span>
            </BrutalButton>
            <BrutalButton size="sm" className="rail__btn" onClick={() => setFocus(true)} title="Focus mode (F): stage and ribbon only">
              <Icon name="focus" /><span className="rail__label">Focus</span>
            </BrutalButton>
          </nav>
        )}
        {focus && (
          <BrutalButton size="sm" className="focus-exit" onClick={() => setFocus(false)}><Icon name="close" />Exit focus (F)</BrutalButton>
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
              recording={recorder.recording}
              overlay={overlay}
              onOverlay={setOverlay}
              errorUnavailable={errorUnavailable}
              varianceUnavailable={varianceUnavailable}
              flowUnavailable={flowUnavailable}
              winds={flowWinds}
              storm={manifest.event ?? null}
              showTrack={showTrack}
              onShowTrack={setShowTrack}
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
            <BrutalPanel title="Frame player" className={cx(runs.length > 0 || !runsLoaded ? "player-pending" : undefined)}>
              <p className="muted">
                {!runsLoaded ? "Loading runs…" : runs.length === 0
                  ? "No runs found. Run sattsr infer first."
                  : "Loading run…"}
              </p>
            </BrutalPanel>
          )}
        </main>

        {showInspector && (
          <aside className="shell__inspector" aria-label="Frame details">
            {inspector}
            {geo}
          </aside>
        )}
      </div>
      )}

      {stacked && runsLoaded && ledger}
      {stacked && runsLoaded && storm}

      {runsLoaded && !focus && analysis}

      {runsLoaded && !focus && <Footer version={version} manifest={manifest} />}

      <Overlay open={runsOpen} onClose={() => setRunsOpen(false)} title="Runs & filters" variant="drawer">
        {sidebar}
      </Overlay>
      <Overlay open={exportOpen} onClose={() => setExportOpen(false)} title="Export" variant="dialog">
        {exportPanel}
      </Overlay>
      {layout === "mobile" && (
        <>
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
