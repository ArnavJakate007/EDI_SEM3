import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
// Self-hosted fonts (SIL OFL-1.1): no request to a font CDN. One weight (700,
// display-only) per new section-identity font -- "load fonts efficiently and
// avoid unnecessary font weights".
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "@fontsource/ibm-plex-sans/latin-700.css";
import "@fontsource/rajdhani/latin-700.css";
import "@fontsource/space-mono/latin-700.css";
import "@fontsource/dm-sans/latin-700.css";
import "@fontsource/source-serif-4/latin-700.css";
import "leaflet/dist/leaflet.css";
import "./styles/tokens.css";
import "./styles/brutal.css";
import "./styles/app.css";
import "./styles/landing.css";
import { AppRoutes } from "./AppRoutes";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  </StrictMode>,
);
