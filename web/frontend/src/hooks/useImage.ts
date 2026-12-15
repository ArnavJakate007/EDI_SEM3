import { useEffect, useState } from "react";

/** A decoded image for canvas drawing, or null while loading / on 404. */
export function useImage(url: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<{ url: string; el: HTMLImageElement } | null>(null);

  useEffect(() => {
    if (!url) return;
    let live = true;
    const el = new Image();
    el.decoding = "async";
    el.src = url;
    el.decode()
      .then(() => live && setImg({ url, el }))
      .catch(() => live && setImg(null));
    return () => {
      live = false;
    };
  }, [url]);

  return img && img.url === url ? img.el : null;
}
