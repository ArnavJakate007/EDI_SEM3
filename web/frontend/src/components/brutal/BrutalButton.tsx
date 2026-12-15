import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentPropsWithRef, ReactNode } from "react";
import { cx, toneClass, type Tone } from "./tone";

type Common = {
  tone?: Tone;
  size?: "md" | "sm";
  /** Toggle state. Pressed buttons render inverted and expose aria-pressed. */
  pressed?: boolean;
  children?: ReactNode;
};

// React 19 passes `ref` as an ordinary prop, so it flows through `...rest`.
type AsButton = Common & ComponentPropsWithRef<"button"> & { href?: undefined };
type AsLink = Common & ComponentPropsWithRef<"a"> & { href: string };

/** Pill button with the press-into-the-page interaction. Renders <a> when given href. */
export function BrutalButton(props: AsButton | AsLink) {
  const { tone = "default", size = "md", pressed, className, children, ...rest } = props;
  const classes = cx(
    "brutal-button",
    "brutal-press",
    size === "sm" && "brutal-button--sm",
    toneClass(pressed ? "inverted" : tone),
    className,
  );

  if (rest.href !== undefined) {
    return (
      <a className={classes} {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}>
        {children}
      </a>
    );
  }
  const buttonProps = rest as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button
      type="button"
      className={classes}
      aria-pressed={pressed === undefined ? undefined : pressed}
      {...buttonProps}
    >
      {children}
    </button>
  );
}
