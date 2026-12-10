import { hrefFor, onLinkClick, VIEWS, type View } from "./router";

/** The product switch shared by every view's top bar. */
export function ProductNav({ view }: { view: View }) {
  return (
    <nav className="pnav" aria-label="Product">
      <a className="brand" href={hrefFor("home")} onClick={onLinkClick} aria-label="SatTSR home">
        <b>Sat<i>TSR</i></b>
      </a>
      <span className="pnav-links">
        {VIEWS.map((v) => (
          <a key={v.id} href={hrefFor(v.id)} onClick={onLinkClick} aria-current={view === v.id ? "page" : undefined} data-testid={`nav-${v.id}`}>
            {v.label}
          </a>
        ))}
      </span>
    </nav>
  );
}
