let cached: boolean | undefined;

export function hasWebGL(): boolean {
  if (cached !== undefined) return cached;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    cached = Boolean(gl);
    (gl as WebGL2RenderingContext | null)?.getExtension("WEBGL_lose_context")?.loseContext();
    return cached;
  } catch {
    cached = false;
    return false;
  }
}

export function shouldShowGlobe(webgl: boolean, reducedMotion: boolean): boolean {
  return webgl && !reducedMotion;
}
