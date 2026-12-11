import { BrutalButton, BrutalSelect } from "./brutal";
import type { RunSummary } from "../lib/api";
import type { ThemeChoice } from "../hooks/useTheme";

import { Icon } from "./Icon";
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
  onOpenRuns: () => void;
  onOpenDetails: () => void;
};

const THEME_LABEL: Record<ThemeChoice, string> = { system: "Auto", light: "Light", dark: "Dark" };

export function Header(props: Props) {
  const { runs, runId, onRun, mode, onMode, theme, onCycleTheme, compact, onOpenRuns, onOpenDetails } = props;
  return (
    <header className="app-header brutal-panel brutal--header">
      <div className="app-header__brand">
        <h1 className="app-header__title">sattsr</h1>
        <p className="app-header__subtitle">Temporal Super Resolution · original vs AI-interpolated</p>
      </div>

      <div className="app-header__controls">
        {compact && (
          <BrutalButton size="sm" onClick={onOpenRuns} aria-haspopup="dialog">
            <Icon name="runs" />Runs
          </BrutalButton>
        )}
        <label className="app-header__run">
          <span className="sr-only">Run</span>
          <BrutalSelect
            id="run-select"
            value={runId ?? ""}
            onChange={(e) => onRun(e.target.value)}
            aria-label="Select an inference run"
            disabled={runs.length === 0}
          >
            {runs.length === 0 && <option value="">No runs</option>}
            {runs.map((r) => (
              <option key={r.run_id} value={r.run_id}>
                {r.run_id} ({r.sensor})
              </option>
            ))}
          </BrutalSelect>
        </label>

        <div className="pill-group" role="group" aria-label="Dashboard mode">
          <BrutalButton size="sm" pressed={mode === "research"} onClick={() => onMode("research")}>
            Research
          </BrutalButton>
          <BrutalButton size="sm" pressed={mode === "ops"} onClick={() => onMode("ops")}>
            Ops
          </BrutalButton>
        </div>

        {compact && (
          <BrutalButton size="sm" onClick={onOpenDetails} aria-haspopup="dialog">
            Frame details
          </BrutalButton>
        )}

        <BrutalButton size="sm" onClick={onCycleTheme} aria-label={`Theme: ${THEME_LABEL[theme]}. Change theme`}>
          <Icon name="theme" />{THEME_LABEL[theme]}
        </BrutalButton>
      </div>
    </header>
  );
}
