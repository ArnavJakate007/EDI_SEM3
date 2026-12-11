import { LIMITATIONS, LIMITATIONS_INTRO } from "./content";

export function Limitations() {
  return (
    <section className="limitations">
      <div className="container limitations__layout">
        <div className="section-head">
          <h2>{LIMITATIONS_INTRO.headline}</h2>
          <p className="lead muted">{LIMITATIONS_INTRO.body}</p>
        </div>

        <div className="limitations__matrix">
          {LIMITATIONS.map((item) => (
            <details className="limitations__row" key={item.number}>
              <summary className="limitations__summary">
                <span className="limitations__number num">{item.number}</span>
                <h3>{item.title}</h3>
                <span className="limitations__status">{item.status}</span>
              </summary>
              <div className="limitations__content">
                <p className="muted">{item.explanation}</p>
                <code className="limitations__doc">{item.doc}</code>
              </div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
