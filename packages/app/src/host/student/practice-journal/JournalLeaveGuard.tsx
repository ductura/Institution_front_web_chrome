import { Button, Dialog } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { nextPath } from "../../../bases";
import { internalRoute } from "../../../routes";
import { useHost } from "../../context";
import styles from "./journal.module.css";
import { practiceJournalText as t } from "./messages.hr";

/** Mounted only while there is work to lose, including drafts in other placements. */
export function JournalLeaveGuard() {
  const { base } = useHost();
  const router = useRouter();
  const [destination, setDestination] = useState<string | null>(null);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    // Host handles internal links without unloading. Ask before its document listener runs.
    const follow = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!link || link.hasAttribute("download") || link.hasAttribute("data-edge") || (link.getAttribute("target") ?? "_self") !== "_self") return;
      const route = internalRoute(link.getAttribute("href") ?? "", base);
      if (!route || route.split(/[?#]/, 1)[0] === "/student/dnevnik-prakse") return;
      event.preventDefault();
      setDestination(route);
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("click", follow, true);
    };
  }, [base]);

  if (!destination) return null;
  const stay = () => setDestination(null);
  return (
    <div className={styles.leavePrompt}><Dialog open title={t.leaveTitle} onClose={stay} actions={<>
      <Button onClick={stay}>{t.stay}</Button>
      <Button tone="quiet" onClick={() => { setDestination(null); router.push(nextPath(base, destination)); }}>{t.leave}</Button>
    </>}>
      <p>{t.leaveBody}</p>
    </Dialog></div>
  );
}
