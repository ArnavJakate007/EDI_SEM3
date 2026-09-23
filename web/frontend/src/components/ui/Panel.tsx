import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./util";

type Props = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  title?: ReactNode;
  actions?: ReactNode;
  /** "bare" drops the surface entirely and keeps only the rhythm. */
  variant?: "default" | "elevated" | "bare";
  as?: "section" | "div" | "figure" | "aside";
};

/** A top-level region: one hairline border, almost no shadow. */
export function Panel({
  title, actions, as: Tag = "section", variant = "default", className, children, ...rest
}: Props) {
  return (
    <Tag className={cx("panel", variant !== "default" && `panel--${variant}`, className)} {...rest}>
      {(title != null || actions != null) && (
        <div className="panel__head">
          {title != null && <h2 className="panel__title">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}
