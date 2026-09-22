import { useCallback, useEffect, useMemo, useState } from "react";
import { BrutalPanel } from "./components/brutal";
import { Footer } from "./components/Footer";
import { FramePlayer, type HoverPoint, type Series } from "./components/FramePlayer";
import { GeoMap } from "./components/GeoMap";
import { Header, type Mode } from "./components/Header";
import { Inspector } from "./components/Inspector";
import { MetricsTab } from "./components/MetricsTab";
import { Overlay } from "./components/Overlay";
import { PendingTab } from "./components/PendingTab";
import { Sidebar } from "./components/Sidebar";
import { TabBar, type TabId } from "./components/TabBar";
import { Timeline } from "./components/Timeline";
import { useFrameMetadata } from "./hooks/useFrameMetadata";
import { useLayout } from "./hooks/useMediaQuery";
import { useTheme } from "./hooks/useTheme";
import { api, type HeadToHead, type Manifest, type ReportSummary, type RunSummary } from "./lib/api";
import type { BBox } from "./lib/geo";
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
  const [version, setVersion] = useState<string | null>(null);

  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(DEFAULT_SPEED_INDEX);
  const [series, setSeries] = useState<Series>("interpolated");
  const [hover, setHover] = useState<HoverPoint | null>(null);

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
    api.manifest(runId).then((m) => live && setManifest(m));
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

  const geo = manifest && (
    <GeoMap
      bbox={(meta.data?.bbox as BBox | undefined) ?? null}
      subLon={meta.data?.subsatellite_lon ?? null}
      sensor={manifest.sensor}
      hover={hover}
      theme={theme}
    />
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
        onOpenRuns={() => setRunsOpen(true)}
        onOpenDetails={() => setDetailsOpen(true)}
      />

      <div className={`shell shell--${layout}`}>
        {layout === "desktop" && <aside className="shell__side" aria-label="Runs and filters">{sidebar}</aside>}
        {layout === "tablet" && (
          <details className="shell__side-collapsible brutal-panel">
            <summary className="brutal-focus">Runs, filters &amp; stats</summary>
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
            <BrutalPanel title="Frame player">
              <p className="muted">
                {!runsLoaded ? "Loading runs…" : runs.length === 0
                  ? "No runs found. Run sattsr infer first."
                  : "Loading run…"}
              </p>
            </BrutalPanel>
          )}
        </main>

        {layout !== "mobile" && manifest && (
          <aside className="shell__inspector" aria-label="Frame details">
            {inspector}
            {geo}
          </aside>
        )}
      </div>

      <section className="analysis" aria-label="Analysis">
        <TabBar active={tab} onChange={setTab} />
        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="analysis__panel">
          {tab === "metrics" ? <MetricsTab summary={summary} theme={theme} /> : <PendingTab tab={tab} />}
        </div>
      </section>

      <Footer version={version} manifest={manifest} />

      {layout === "mobile" && (
        <>
          <Overlay open={runsOpen} onClose={() => setRunsOpen(false)} title="Runs & filters" variant="drawer">
            {sidebar}
          </Overlay>
          <Overlay open={detailsOpen} onClose={() => setDetailsOpen(false)} title="Frame details" variant="modal">
            {inspector}
            {geo}
          </Overlay>
        </>
      )}
    </div>
  );
}
