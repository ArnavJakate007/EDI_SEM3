import { Contrast, PanelRight, Satellite, SlidersHorizontal } from "lucide-react";
import { Badge, Button, SegmentedControl, Select } from "./ui";
import type { RunSummary } from "../lib/api";
import type { ThemeChoice } from "../hooks/useTheme";

export type Mode = "research" | "ops";

type Props = {
  runs: RunSummary[];
  runId: string | null;
  onRun: (runId: string) => void;
  mode: Mode;
  onMode: (mode: Mode) => void;
  theme: ThemeChoice;
  onCycleTheme: () => void;
  compact: boolean;
  sensor: string | null;
  onOpenRuns: () => void;
  onOpenDetails: () => void;
};

const THEME_LABEL: Record<ThemeChoice, string> = { system: "Auto", light: "Light", dark: "Dark" };

/** Slim application bar: identity, the active run, workspace mode, nothing more. */
export function Header(props: Props) {
  const {
    runs, runId, onRun, mode, onMode, theme, onCycleTheme, compact, sensor,
    onOpenRuns, onOpenDetails,
  } = props;

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <span className="app-header__mark" aria-hidden="true"><Satellite size={16} /></span>
        <span className="app-header__title">sattsr</span>
        <span className="app-header__divider" aria-hidden="true" />
        <p className="app-header__subtitle">Temporal satellite analysis</p>
      </div>

      <div className="app-header__controls">
        {compact && (
          <Button size="sm" variant="secondary" onClick={onOpenRuns} aria-haspopup="dialog">
            <SlidersHorizontal size={14} /> Runs
          </Button>
        )}

        {sensor && !compact && <Badge tone="outline" dot>{sensor}</Badge>}

        <label className="app-header__run">
          <span className="sr-only">Run</span>
          <Select
            id="run-select"
            value={runId ?? ""}
            onChange={(e) => onRun(e.target.value)}
            aria-label="Select an inference run"
            disabled={runs.length === 0}
          >
            {runs.length === 0 && <option value="">No runs</option>}
            {runs.map((r) => (
              <option key={r.run_id} value={r.run_id}>{r.run_id}</option>
            ))}
          </Select>
        </label>

        <SegmentedControl
          label="Workspace"
          value={mode}
          onChange={onMode}
          options={[
            { value: "research", label: "Research" },
            { value: "ops", label: "Ops" },
          ]}
        />

        {compact && (
          <Button size="sm" variant="secondary" onClick={onOpenDetails} aria-haspopup="dialog">
            <PanelRight size={14} /> Details
          </Button>
        )}

        <Button
          size="sm"
          icon
          variant="ghost"
          onClick={onCycleTheme}
          aria-label={`Theme: ${THEME_LABEL[theme]}. Change theme`}
          title={`Theme: ${THEME_LABEL[theme]}`}
        >
          <Contrast size={16} />
        </Button>
      </div>
    </header>
  );
}
