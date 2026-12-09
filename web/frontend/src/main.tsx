import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
// Self-hosted fonts (SIL OFL-1.1): no request to a font CDN. The dashboard
// uses Space Grotesk for technical labels (--font-display) and Inter Tight for headings; the
// landing page overrides --font-display locally to Inter Tight -- a
// headline-tuned companion to Inter, not an unrelated "display font", plus
// Inter for body and IBM Plex Mono for technical labels.
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/inter-tight/latin-700.css";
import "@fontsource/inter-tight/latin-800.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "leaflet/dist/leaflet.css";
import "./styles/tokens.css";
import "./styles/brutal.css";
import "./styles/app.css";
import "./styles/landing.css";
import { AppRoutes } from "./AppRoutes";
import { applyInitialTheme } from "./hooks/useTheme";

applyInitialTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  </StrictMode>,
);
