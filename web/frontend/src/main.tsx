import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
// Self-hosted fonts (SIL OFL-1.1): no request to a font CDN. Mona Sans is the
// one family, set expanded and light for heads and at normal width for reading;
// IBM Plex Mono is kept only for code and measured figures.
import "@fontsource-variable/mona-sans/wdth.css";
import "@fontsource/ibm-plex-mono/latin-400.css";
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
