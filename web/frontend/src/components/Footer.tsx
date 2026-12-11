import { BrutalButton } from "./brutal";
import { api, type Manifest } from "../lib/api";

import { Icon } from "./Icon";
type Props = { version: string | null; manifest: Manifest | null };

export function Footer({ version, manifest }: Props) {
  return (
    <footer className="app-footer brutal-card">
      <p className="app-footer__disclaimer">
        Frames marked <strong>Synthetic</strong> are AI-generated and are not observations.
        They are decision-support augmentation only.
      </p>
      <div className="app-footer__row">
        <span className="mono small">sattsr {version ?? "…"}</span>
        {manifest && (
          <dl className="app-footer__facts">
            <div><dt>Run</dt><dd className="mono">{manifest.run_id}</dd></div>
            <div><dt>Frames</dt><dd className="num">{manifest.frames.length}</dd></div>
            <div><dt>Synthetic</dt><dd className="num">{manifest.n_synthetic}</dd></div>
          </dl>
        )}
        {manifest && (
          <BrutalButton id="download-nc" size="sm" href={api.downloadUrl(manifest.run_id)} download>
            <Icon name="download" />Download .nc
          </BrutalButton>
        )}
      </div>
    </footer>
  );
}
