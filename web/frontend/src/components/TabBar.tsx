import { useRef, type KeyboardEvent } from "react";
import { cx } from "./brutal";

export type TabId = "metrics" | "error" | "confidence" | "motion" | "monitor";

export const TABS: Array<{ id: TabId; label: string }> = [
  { id: "metrics", label: "Metrics" },
  { id: "error", label: "Error" },
  { id: "confidence", label: "Confidence" },
  { id: "motion", label: "Motion" },
  { id: "monitor", label: "Monitor" },
];

type Props = { active: TabId; onChange: (id: TabId) => void };

/** Tab bar. The active tab keeps its inverted class (tests read it) and is drawn as
 * an azure underline in app.css. Arrow keys move. */
export function TabBar({ active, onChange }: Props) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = TABS.length - 1;
    const next =
      e.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : e.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : e.key === "Home" ? 0
      : e.key === "End" ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();          // arrows here move tabs, not frames
    onChange(TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div className="tabbar" role="tablist" aria-label="Analysis views">
      {TABS.map((tab, i) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            className={cx("brutal-button", "brutal-press", "tabbar__tab", selected && "brutal--inverted")}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
