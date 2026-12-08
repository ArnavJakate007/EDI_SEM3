// Shared Vitest environment stubs. jsdom implements neither API; without
// these, any test touching framer-motion's whileInView (IntersectionObserver)
// or GSAP's ScrollTrigger.registerPlugin (matchMedia, called unconditionally
// at module load) throws before the test body even runs.

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
if (typeof window.IntersectionObserver !== "function") {
  // @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
  window.IntersectionObserver = MockIntersectionObserver;
}

if (typeof window.matchMedia !== "function") {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {
      return false;
    },
  })) as unknown as typeof window.matchMedia;
}
