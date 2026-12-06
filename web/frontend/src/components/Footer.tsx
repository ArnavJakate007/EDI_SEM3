import { BrutalButton } from "./brutal";
import { api, type Manifest } from "../lib/api";

type Props = { version: string | null; manifest: Manifest | null };

export function Footer({ version, manifest }: Props) {
  return (
    <footer className="app-footer brutal-card">
      <p className="app-footer__disclaimer">
        Frames marked <strong>SYNTHETIC</strong> are AI-generated and are not observations.
        They are decision-support augmentation only.
      </p>
      <div className="app-footer__row">
        <span className="mono small">sattsr {version ?? "…"}</span>
        {manifest && (
          <span className="mono small">
            {manifest.run_id} · {manifest.frames.length} frames · {manifest.n_synthetic} synthetic
          </span>
        )}
        {manifest && (
          <BrutalButton id="download-nc" size="sm" href={api.downloadUrl(manifest.run_id)} download>
            ⤓ Download .nc
          </BrutalButton>
        )}
      </div>
    </footer>
  );
}
