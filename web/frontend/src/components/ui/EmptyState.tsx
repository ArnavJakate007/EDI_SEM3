import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

type Props = {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  /** What the reader can do about it: a button, a link, a command to run. */
  actions?: ReactNode;
};

/**
 * Says what is absent and why, never a placeholder number. The icon is decorative:
 * the heading carries the meaning, so it stays out of the accessibility tree.
 */
export function EmptyState({ icon: Icon, title, children, actions }: Props) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon" aria-hidden="true">
        <Icon size={18} strokeWidth={1.75} />
      </span>
      <h3>{title}</h3>
      {children}
      {actions}
    </div>
  );
}
