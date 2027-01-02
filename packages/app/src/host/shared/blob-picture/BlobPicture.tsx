"use client";

// A picture the page holds as bytes, drawn on a canvas: the page's policy lets an <img> load only from our own address.
import { useEffect, useRef, useState } from "react";

export function BlobPicture({ read, alt, className, messageClass, loading, none }: {
  /** Null when there is nothing to show. The picture is read again only when this function is another one. */
  readonly read: () => Promise<Blob | null>;
  readonly alt: string;
  readonly className?: string | undefined;
  readonly messageClass?: string | undefined;
  readonly loading: string;
  readonly none: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "none" | "image">("loading");
  useEffect(() => {
    let live = true;
    const draw = async (): Promise<void> => {
      const image = await read();
      if (!live) return;
      if (image === null) return setState("none");
      const bitmap = await createImageBitmap(image);
      try {
        const target = canvas.current;
        const context = target?.getContext("2d") ?? null;
        if (!live) return;
        if (target === null || context === null) return setState("none");
        target.width = bitmap.width;
        target.height = bitmap.height;
        context.drawImage(bitmap, 0, 0);
        setState("image");
      } finally {
        bitmap.close();
      }
    };
    setState("loading");
    draw().catch(() => { if (live) setState("none"); });
    return () => { live = false; };
  }, [read]);
  return <>
    {state === "loading" && <p className={messageClass} role="status">{loading}</p>}
    {state === "none" && <p className={messageClass} role="status">{none}</p>}
    <canvas ref={canvas} className={className} hidden={state !== "image"} role="img" aria-label={alt} />
  </>;
}
