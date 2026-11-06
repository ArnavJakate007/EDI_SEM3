import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
// Self-hosted fonts (SIL OFL-1.1): no request to a font CDN. Two primary
// families only (display + body), plus monospace for technical labels --
// not a different display font per section.
import "@fontsource/space-grotesk/latin-700.css";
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  </StrictMode>,
);
