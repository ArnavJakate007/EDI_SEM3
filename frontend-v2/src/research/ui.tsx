import { useState, type ReactNode } from "react";
import { hrefFor, onLinkClick } from "../shell/router";

export function SectionHead({ n, title, lede, children }: { n: string; title: string; lede: ReactNode; children?: ReactNode }) {
  return (
    <header className="sh">
      <div className="sh-main">
        <span className="sh-n">{n}</span>
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
      </div>
      {children && <div className="sh-side">{children}</div>}
    </header>
  );
}

/** A figure with caption, source line and a table view (tooltips enhance, never gate). */
export function Figure({ title, caption, source, table, children, actions, id }: {
  title: ReactNode; caption?: ReactNode; source?: ReactNode; table?: ReactNode; children: ReactNode; actions?: ReactNode; id?: string;
}) {
  const [showTable, setShowTable] = useState(false);
  return (
    <figure className="fig" data-testid={id}>
      <div className="fig-head">
        <h3>{title}</h3>
        <div className="fig-actions">
          {actions}
          {table && <button className="lnk" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>{showTable ? "Chart" : "Table"}</button>}
        </div>
      </div>
      <div className="fig-body">{showTable && table ? <div className="fig-table">{table}</div> : children}</div>
      {(caption || source) && (
        <figcaption>
          {caption}
          {source && <span className="src">{source}</span>}
        </figcaption>
      )}
    </figure>
  );
}

/** A designed "this cannot be shown" state: what is missing, why, and what would produce it. */
export function Unavailable({ title, why, needs, children, id }: { title: string; why: ReactNode; needs?: ReactNode[]; children?: ReactNode; id?: string }) {
  return (
    <div className="unavail" role="note" data-testid={id ?? "unavailable"}>
      <div className="unavail-ico" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>
      </div>
      <div className="unavail-body">
        <h3>{title}</h3>
        <p>{why}</p>
        {needs && needs.length > 0 && (
          <div className="needs">
            <span>What would make this available</span>
            <ul>{needs.map((n, i) => <li key={i}>{n}</li>)}</ul>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label, disabled }: {
  value: T; options: Array<{ id: T; label: string; hint?: string }>; onChange: (v: T) => void; label: string; disabled?: Partial<Record<T, string>>;
}) {
  return (
    <div className="seg rs-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} disabled={!!disabled?.[o.id]} title={disabled?.[o.id] ?? o.hint} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Deep link into the Console on a given frame (and mode). */
export function ConsoleLink({ run, index, mode = "observe", children, className = "go" }: { run: string; index: number; mode?: string; children?: ReactNode; className?: string }) {
  return (
    <a className={className} href={hrefFor("console", { run, f: index, mode: mode === "observe" ? undefined : mode })} onClick={onLinkClick} data-testid="open-in-console">
      {children ?? <>Open in Console</>}
      <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 11l6-6M6 5h5v5" /></svg>
    </a>
  );
}

export function Stat({ label, value, unit, sub, tone }: { label: ReactNode; value: ReactNode; unit?: string; sub?: ReactNode; tone?: string }) {
  return (
    <div className="stat-x" data-tone={tone}>
      <span className="stat-l">{label}</span>
      <span className="stat-v">{value}{unit && <small>{unit}</small>}</span>
      {sub && <span className="stat-s">{sub}</span>}
    </div>
  );
}

/** Status mark with a shape and a word, never colour alone. */
export function StatusMark({ state, children }: { state: "ok" | "missing" | "partial" | "loading"; children: ReactNode }) {
  const icon = state === "ok"
    ? <path d="M4 8.5l2.6 2.6L12 5.5" />
    : state === "partial" ? <path d="M4 8h8" /> : state === "loading" ? <circle cx="8" cy="8" r="3" /> : <path d="M5 5l6 6M11 5l-6 6" />;
  return (
    <span className="smark" data-state={state}>
      <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">{icon}</svg>
      {children}
    </span>
  );
}

export function Skeleton({ h = 240 }: { h?: number }) {
  return <div className="skel" style={{ height: h }} role="status" aria-label="Loading" />;
}
