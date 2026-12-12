import { useEffect, useRef, type ReactNode } from "react";
import { BrutalButton, cx } from "./brutal";

import { Icon } from "./Icon";
type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  /**
   * "drawer" slides in from the left; "modal" fills the viewport inset (mobile
   * details); "dialog" is a centred, content-sized window (crop inspector).
   */
  variant: "drawer" | "modal" | "dialog";
  children: ReactNode;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The dialog's tab stops, in order: never a hidden or inert one. */
function tabStops(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => !el.closest("[hidden], [inert]") && el.getAttribute("aria-hidden") !== "true",
  );
}

/**
 * Dialog chrome shared by the run drawer, the export dialog and the mobile
 * frame-details modal. It is modal in fact as well as in name: Esc closes, focus
 * moves in on open, Tab wraps inside it, the page behind is inert while it is
 * open, and focus returns to the opener on close.
 */
export function Overlay({ open, onClose, title, variant, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
        return;
      }
      const dialog = dialogRef.current;
      if (e.key !== "Tab" || !dialog) return;
      const stops = tabStops(dialog);
      if (stops.length === 0) {
        e.preventDefault();
        dialog.focus();
        return;
      }
      const first = stops[0];
      const last = stops[stops.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === dialog || !dialog.contains(at))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !dialog.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);

    // Everything beside the overlay leaves the tab order and the accessibility
    // tree until it closes; only what this overlay marked is restored.
    const root = rootRef.current;
    const muted: Element[] = [];
    for (const sibling of Array.from(root?.parentElement?.children ?? [])) {
      if (sibling === root || sibling.hasAttribute("inert")) continue;
      sibling.setAttribute("inert", "");
      muted.push(sibling);
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      for (const el of muted) el.removeAttribute("inert");
      document.body.style.overflow = prevOverflow;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const titleId = `overlay-title-${variant}`;
  return (
    <div ref={rootRef} className="overlay" onClick={onClose}>
      <div
        ref={dialogRef}
        className={cx("overlay__dialog", "brutal-panel", `overlay__dialog--${variant}`)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="overlay__head">
          <h2 id={titleId} className="brutal-panel__title">{title}</h2>
          <BrutalButton size="sm" onClick={onClose} aria-label={`Close ${title}`}><Icon name="close" /></BrutalButton>
        </div>
        {children}
      </div>
    </div>
  );
}
