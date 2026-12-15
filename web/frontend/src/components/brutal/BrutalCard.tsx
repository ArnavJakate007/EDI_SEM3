import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./tone";

type Props = HTMLAttributes<HTMLElement> & {
  title?: ReactNode;
  /** Render as a <section> (default) or a plain <div>. */
  as?: "section" | "div" | "article";
};

/** A standard bordered card: 3px outline, 16px radius, hard 6px shadow. */
export function BrutalCard({ title, as: Tag = "section", className, children, ...rest }: Props) {
  return (
    <Tag className={cx("brutal-card", className)} {...rest}>
      {title != null && <h3 className="brutal-card__title">{title}</h3>}
      {children}
    </Tag>
  );
}
