import type { HTMLAttributes, MouseEventHandler, ReactNode } from "react";
import { cx, toneClass, type Tone } from "./tone";

type Props = Omit<HTMLAttributes<HTMLElement>, "onClick"> & {
  tone?: Tone;
  children?: ReactNode;
  /** A clickable badge becomes a real <button> and gains the press interaction. */
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

/** Pill status label. Static by default; interactive only when it does something. */
export function BrutalBadge({ tone = "default", className, onClick, children, ...rest }: Props) {
  const classes = cx("brutal-badge", toneClass(tone), onClick && "brutal-press", className);
  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} {...rest}>
        {children}
      </button>
    );
  }
  return (
    <span className={classes} {...rest}>
      {children}
    </span>
  );
}
