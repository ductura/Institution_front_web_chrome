"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { routerPath } from "../../../bases";

type Link = { saveData?: boolean; effectiveType?: string };

/** Extra requests are unwelcome with data saving on or on a link slower than 4G. */
function spare(): boolean {
  const link = (navigator as Navigator & { connection?: Link }).connection;
  return !!link && (link.saveData === true || (link.effectiveType ?? "4g") !== "4g");
}

/** Prepares the route of the work the teacher will probably open next, once the browser is idle.
 * Only the route is prepared, as on hover in TeachingDesk: the work itself is read when it opens. */
export function useIdlePrefetch(href: string | undefined): void {
  const router = useRouter();
  useEffect(() => {
    if (!href) return;
    const run = () => {
      if (!document.hidden && navigator.onLine && !spare()) router.prefetch(routerPath(href), { kind: "full" });
    };
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run);
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(run, 2000);
    return () => window.clearTimeout(timer);
  }, [href, router]);
}
