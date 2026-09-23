import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./util";

type Props = HTMLAttributes<HTMLElement> & {
  title?: ReactNode;
  actions?: ReactNode;
  as?: "section" | "div" | "article";
};

/** A hairline surface. Used sparingly: most content needs spacing, not a box. */
export function Card({ title, actions, as: Tag = "section", className, children, ...rest }: Props) {
  return (
    <Tag className={cx("card", className)} {...rest}>
      {(title != null || actions != null) && (
        <div className="panel__head">
          {title != null && <h3 className="card__title">{title}</h3>}
          {actions}
        </div>
      )}
      {children}
    </Tag>
  );
}
