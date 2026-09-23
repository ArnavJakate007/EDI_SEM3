import type { ReactNode } from "react";
import { cx } from "./util";

type Props = {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  /** Emphasise this figure in teal; for the one number that matters most. */
  accent?: boolean;
  className?: string;
};

/** One figure in a metric row: a number and its label, with no box around it. */
export function Metric({ label, value, detail, accent, className }: Props) {
  return (
    <div className={cx("metric", className)}>
      <div className={cx("metric__value", accent && "metric__value--accent")}>{value}</div>
      <div className="metric__label">{label}</div>
      {detail != null && <div className="metric__detail">{detail}</div>}
    </div>
  );
}
