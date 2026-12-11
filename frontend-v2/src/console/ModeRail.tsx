import { MODES, type Block, type Mode } from "../domain/availability";
import { Icon } from "../ui/icons";

const ICON: Record<Mode, keyof typeof Icon> = { observe: "observe", compare: "compare", error: "error", sigma: "sigma", winds: "winds", export: "export" };

export function ModeRail({ mode, blocks, onMode, onDetails, detailsOpen }: {
  mode: Mode; blocks: Record<Mode, Block>; onMode: (m: Mode) => void; onDetails: () => void; detailsOpen: boolean;
}) {
  return (
    <nav className="rail" aria-label="Analysis mode">
      {MODES.map((m) => {
        const blocked = !blocks[m.id].ok;
        return (
          <button key={m.id} aria-pressed={mode === m.id} aria-disabled={blocked || undefined} data-testid={`mode-${m.id}`}
            aria-label={m.label} aria-describedby={`tip-${m.id}`} onClick={() => onMode(m.id)}>
            {Icon[ICON[m.id]]}
            <span className="lbl">{m.label.length > 8 ? m.short : m.label}</span>
            {blocked && <i className="off" aria-hidden="true" />}
            <span className="tip" role="tooltip" id={`tip-${m.id}`}>
              <b>{m.label}</b>
              {blocked ? `Unavailable here. ${(blocks[m.id] as { reason: string }).reason}` : ""}
            </span>
          </button>
        );
      })}
      <span className="sp" />
      <button aria-pressed={detailsOpen} onClick={onDetails} className="details-btn" data-testid="details-toggle" title="Frame details">
        {Icon.details}<span className="lbl">Details</span>
      </button>
    </nav>
  );
}
