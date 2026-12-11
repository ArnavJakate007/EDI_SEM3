import { useState } from "react";
import { RESEARCH_FINDINGS, RESEARCH_INTRO } from "./content";

export function ResearchFindings() {
  const [selectedId, setSelectedId] = useState(RESEARCH_FINDINGS[0].id);
  const selected = RESEARCH_FINDINGS.find((f) => f.id === selectedId) ?? RESEARCH_FINDINGS[0];
  const selectedIndex = RESEARCH_FINDINGS.findIndex((f) => f.id === selectedId);

  return (
    <section className="research-findings">
      <div className="container">
        <div className="section-head section-head--split">
          <h2>{RESEARCH_INTRO.headline}</h2>
          <p className="lead muted">{RESEARCH_INTRO.body}</p>
        </div>

        <div className="research-findings__explorer">
          <ol className="research-findings__index">
            {RESEARCH_FINDINGS.map((finding) => (
              <li key={finding.id}>
                <button
                  type="button"
                  className="research-findings__item"
                  data-active={selectedId === finding.id}
                  onClick={() => setSelectedId(finding.id)}
                  aria-pressed={selectedId === finding.id}
                >
                  <span className="research-findings__item-question">{finding.question}</span>
                  <span className="research-findings__item-status" data-status={finding.status}>{finding.status}</span>
                </button>
              </li>
            ))}
          </ol>

          <dl className="research-findings__detail" key={selected.id} data-index={selectedIndex}>
            <dt>Hypothesis</dt>
            <dd>{selected.hypothesis}</dd>
            <dt>Setup</dt>
            <dd>{selected.setup}</dd>
            <dt>Result</dt>
            <dd>{selected.result}</dd>
            <dt>Interpretation</dt>
            <dd>{selected.interpretation}</dd>
            <dt>Documentation</dt>
            <dd><code>{selected.doc}</code></dd>
          </dl>
        </div>
      </div>
    </section>
  );
}
