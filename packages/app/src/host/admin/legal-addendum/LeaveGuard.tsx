import { Button, Dialog } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { nextPath } from "../../../bases";
import { internalRoute } from "../../../routes";
import { useHost } from "../../context";
import styles from "./addendum.module.css";
import { legalAddendumMessages as t } from "./messages.hr";

/** Mounted only while there is written text to lose, also when the form is closed (the pattern of JournalLeaveGuard). */
export default function LeaveGuard({ path }: { path: string }) {
  const { base } = useHost();
  const router = useRouter();
  const [destination, setDestination] = useState<string | null>(null);
  const stayRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    // The host follows internal links without unloading, so this asks before its document listener runs.
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.hasAttribute("download") || link.hasAttribute("data-edge") || (link.getAttribute("target") ?? "_self") !== "_self") return;
      const route = internalRoute(link.getAttribute("href") ?? "", base);
      if (!route || route.split(/[?#]/, 1)[0] === path) return;
      event.preventDefault();
      setDestination(route);
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", follow, true);
    };
  }, [base, path]);

  if (destination === null) return null;
  const stay = () => setDestination(null);
  return (
    <Dialog open title={t.leaveTitle} onClose={stay} initialFocus={stayRef} actions={<>
      <Button tone="danger" onClick={() => { stay(); router.push(nextPath(base, destination)); }}>{t.leave}</Button>
      <Button ref={stayRef} onClick={stay}>{t.stay}</Button>
    </>}>
      <div className={styles.warning}>
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 4 2.8 20h18.4L12 4Zm0 6v4.5m0 2.6v.1" /></svg>
        <p>{t.leaveBody}</p>
      </div>
    </Dialog>
  );
}
