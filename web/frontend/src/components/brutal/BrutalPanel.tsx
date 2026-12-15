import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./tone";

type Props = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title?: ReactNode;
  /** Controls rendered on the right of the title row. */
  actions?: ReactNode;
  as?: "section" | "div" | "figure" | "aside";
};

/** A top-level container: heavy 4px outline and a 1.5x (9px) hard shadow. */
export function BrutalPanel({ title, actions, as: Tag = "section", className, children, ...rest }: Props) {
  return (
    <Tag className={cx("brutal-panel", className)} {...rest}>
      {(title != null || actions != null) && (
        <div className="brutal-panel__head">
          {title != null && <h2 className="brutal-panel__title">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}
