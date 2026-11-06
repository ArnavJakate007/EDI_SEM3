import { HERO_TAGLINE, HERO_TITLE } from "./components/landing/content";

export function Landing() {
  return (
    <main className="landing">
      <h1>{HERO_TITLE}</h1>
      <p>{HERO_TAGLINE}</p>
    </main>
  );
}
