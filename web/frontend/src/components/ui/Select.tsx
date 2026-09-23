import type { SelectHTMLAttributes } from "react";
import { cx } from "./util";

/** Native select — keeps keyboard and screen-reader behaviour — in quiet chrome. */
export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx("select-wrap", className)}>
      <select className="select" {...rest}>{children}</select>
    </span>
  );
}
