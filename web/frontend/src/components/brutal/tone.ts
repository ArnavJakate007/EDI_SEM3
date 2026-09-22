export type Tone =
  | "default"
  | "inverted"
  | "model"
  | "baseline"
  | "success"
  | "warning"
  | "critical"
  | "header";

export function toneClass(tone: Tone): string {
  return tone === "default" ? "" : `brutal--${tone}`;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}
