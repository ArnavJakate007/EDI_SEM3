import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./util";

export type Segment<T extends string> = {
  value: T;
  label: ReactNode;
  /** Why this option cannot be chosen; shown as a tooltip and disables it. */
  unavailable?: string;
};

type Props<T extends string> = {
  label: string;
  value: T;
  options: Array<Segment<T>>;
  onChange: (value: T) => void;
  className?: string;
};

/**
 * A compact radio group: one choice, visible at a glance, arrow keys to move
 * between options. Used wherever choices are exclusive, in place of a row of
 * separate toggle buttons.
 */
export function SegmentedControl<T extends string>({
  label, value, options, onChange, className,
}: Props<T>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectable = options.filter((o) => !o.unavailable);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();          // arrows move within the group, not the timeline
    const at = selectable.findIndex((o) => o.value === value);
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const next = selectable[(at + step + selectable.length) % selectable.length];
    if (!next) return;
    onChange(next.value);
    refs.current[options.indexOf(next)]?.focus();
  };

  return (
    <div className={cx("segmented", className)} role="radiogroup" aria-label={label}>
      {options.map((option, i) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-disabled={option.unavailable ? true : undefined}
            title={option.unavailable}
            tabIndex={checked ? 0 : -1}
            className="segmented__option"
            onClick={() => !option.unavailable && onChange(option.value)}
            onKeyDown={onKeyDown}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
