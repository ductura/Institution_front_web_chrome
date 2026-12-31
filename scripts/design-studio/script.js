import { useEffect } from "react";

export default function Script({ src, onReady, onError }) {
  useEffect(() => {
    const url = new URL(src, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith("/aplikacija/ogledni-rad/")) return;
    const script = document.createElement("script");
    script.src = url.href;
    script.onload = onReady;
    script.onerror = onError;
    document.head.append(script);
    return () => script.remove();
  }, [src]);
  return null;
}
