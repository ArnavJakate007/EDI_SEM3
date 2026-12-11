import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/newsreader/400.css";
import "@fontsource/newsreader/500.css";
import "@fontsource/newsreader/500-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./styles/tokens.css";
import "./styles/app.css";
import "./styles/research.css";
import "./styles/research-editorial.css";
import { lazy, Suspense, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Research } from "./research/Research";
import { currentView, useLocation } from "./shell/router";

// The landing page (and three.js behind it) loads only when someone opens it.
const Landing = lazy(() => import("./landing/Landing"));

const TITLES = { console: "SatTSR Console", research: "SatTSR Research", home: "SatTSR · Temporal super-resolution for geostationary imagery" } as const;

function Root() {
  const search = useLocation();
  const view = currentView(search);
  useEffect(() => { document.title = TITLES[view]; document.body.dataset.view = view; }, [view]);
  // Keyed by view so each one mounts fresh (the Console re-reads its URL state on mount).
  return <div className="view" key={view}>{view === "research" ? <Research /> : view === "home" ? <Suspense fallback={<div className="veil" style={{ position: "fixed", inset: 0 }} role="status"><i className="spin" />loading</div>}><Landing /></Suspense> : <App />}</div>;
}

createRoot(document.getElementById("root")!).render(<Root />);
