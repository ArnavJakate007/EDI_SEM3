import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted fonts (SIL OFL-1.1): no request to a font CDN.
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-500.css";
import "leaflet/dist/leaflet.css";
import "./styles/tokens.css";
import "./styles/ui.css";
import "./styles/app.css";
import { App } from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
