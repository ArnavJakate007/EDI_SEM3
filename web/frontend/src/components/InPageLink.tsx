import type { AnchorHTMLAttributes, MouseEvent } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  /** The id of the element on this page to jump to. */
  targetId: string;
};

/**
 * A link to an element on this page. Under the HashRouter a bare "#id" href is a
 * route ("/id"), which the catch-all redirects to the landing page, so the jump
 * is made here instead: the page scrolls to the target and focus moves to it, so
 * keyboard and screen-reader users continue from there. The href stays for
 * hover, and a modified click (new tab) is left to the browser.
 */
export function InPageLink({ targetId, onClick, children, ...rest }: Props) {
  const jump = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const target = document.getElementById(targetId);
    if (!target) return;
    e.preventDefault();
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    target.scrollIntoView?.({ behavior: still ? "auto" : "smooth", block: "start" });
    target.focus({ preventScroll: true });
  };
  return (
    <a href={`#${targetId}`} onClick={jump} {...rest}>
      {children}
    </a>
  );
}
