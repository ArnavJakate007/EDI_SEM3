import type { ComponentPropsWithRef, ReactNode } from "react";
import { cx } from "./util";

type Common = {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "md" | "sm";
  /** Toggle state: renders selected and exposes aria-pressed. */
  pressed?: boolean;
  /** Square button holding only an icon; give it an aria-label. */
  icon?: boolean;
  children?: ReactNode;
};

type AsButton = Common & ComponentPropsWithRef<"button"> & { href?: undefined };
type AsLink = Common & ComponentPropsWithRef<"a"> & { href: string };

export function Button(props: AsButton | AsLink) {
  const { variant = "ghost", size = "md", pressed, icon, className, children, ...rest } = props;
  const classes = cx(
    "btn",
    `btn--${variant}`,
    size === "sm" && "btn--sm",
    icon && "btn--icon",
    className,
  );

  if (rest.href !== undefined) {
    return <a className={classes} {...(rest as ComponentPropsWithRef<"a">)}>{children}</a>;
  }
  return (
    <button
      type="button"
      className={classes}
      aria-pressed={pressed === undefined ? undefined : pressed}
      {...(rest as ComponentPropsWithRef<"button">)}
    >
      {children}
    </button>
  );
}
