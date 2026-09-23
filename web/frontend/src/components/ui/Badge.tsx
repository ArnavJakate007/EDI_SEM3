import type { HTMLAttributes, MouseEventHandler, ReactNode } from "react";
import { cx, type Tone } from "./util";

type Props = Omit<HTMLAttributes<HTMLElement>, "onClick"> & {
  tone?: Tone;
  /** Prefix the label with a state dot. */
  dot?: boolean;
  children?: ReactNode;
  onClick?: MouseEventHandler<HTMLButtonElement>;
};

/** Compact status label. Interactive only when it does something. */
export function Badge({ tone = "neutral", dot, className, onClick, children, ...rest }: Props) {
  const classes = cx("badge", tone !== "neutral" && `badge--${tone}`, className);
  const content = (
    <>
      {dot && (
        <span
          className={cx("status-dot", tone !== "neutral" && `status-dot--${tone}`)}
          aria-hidden="true"
        />
      )}
      {children}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={classes} onClick={onClick} {...rest}>{content}</button>
    );
  }
  return <span className={classes} {...rest}>{content}</span>;
}
