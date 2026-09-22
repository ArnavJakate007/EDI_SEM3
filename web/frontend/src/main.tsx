import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted fonts (SIL OFL-1.1): no request to a font CDN.
import "@fontsource/space-grotesk/latin-700.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/ibm-plex-mono/latin-600.css";
import "leaflet/dist/leaflet.css";
import "./styles/tokens.css";
import "./styles/brutal.css";
import "./styles/app.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
