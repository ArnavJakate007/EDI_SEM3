import type { SelectHTMLAttributes } from "react";
import { cx } from "./tone";

/** Native <select> (keeps keyboard + screen-reader behaviour) in bordered pill chrome. */
export function BrutalSelect({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <span className={cx("brutal-select-wrap", className)}>
      <select className="brutal-select" {...rest}>
        {children}
      </select>
    </span>
  );
}
