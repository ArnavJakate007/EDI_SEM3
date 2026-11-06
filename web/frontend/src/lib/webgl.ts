export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl") || canvas.getContext("experimental-webgl"));
  } catch {
    return false;
  }
}

export function shouldShowGlobe(webgl: boolean, reducedMotion: boolean): boolean {
  return webgl && !reducedMotion;
}
