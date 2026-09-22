import { useCallback, useRef, useState } from "react";

/**
 * Record the player canvas to WebM using the browser's own MediaRecorder.
 *
 * WebM (VP9/VP8) rather than MP4: it is royalty-free and needs no dependency at
 * all, where H.264 carries patent licensing and the usual ffmpeg builds are GPL.
 */
const CANDIDATES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

export function recorderMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  return CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export function useCanvasRecorder(fps = 12) {
  const [recording, setRecording] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);

  const start = useCallback(
    (canvas: HTMLCanvasElement, filename: string) => {
      const mimeType = recorderMimeType();
      if (!mimeType || recorder.current) return false;
      const stream = canvas.captureStream(fps);
      const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setRecording(false);
      };
      rec.start();
      recorder.current = rec;
      setRecording(true);
      return true;
    },
    [fps],
  );

  const stop = useCallback(() => {
    recorder.current?.stop();
  }, []);

  return { recording, start, stop, supported: recorderMimeType() !== null };
}
