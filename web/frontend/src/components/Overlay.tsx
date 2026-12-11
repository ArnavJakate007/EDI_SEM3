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

/**
 * Dialog chrome shared by the mobile run drawer and the frame-details modal.
 * Heavy border + hard shadow like every other top-level container. Esc closes,
 * focus moves in on open and returns to the opener on close.
 */
export function Overlay({ open, onClose, title, variant, children }: Props) {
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
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prevOverflow;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const titleId = `overlay-title-${variant}`;
  return (
    <div className="overlay" onClick={onClose}>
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
