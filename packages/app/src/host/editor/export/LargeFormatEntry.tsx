"use client";

import { Button } from "@ductura/ui";
import { useState, type ComponentType } from "react";
import { largeFormatText as t } from "./large-format.messages.hr";
import styles from "./PdfExport.module.css";

type Load = () => Promise<{ default: ComponentType }>;
const loadCheck: Load = () => import("./LargeFormatCheck");

/** TEH-117: the check is loaded only when the student opens it, and a failed load stays inside this block. */
export default function LargeFormatEntry({ load = loadCheck }: { load?: Load }) {
  const [shown, setShown] = useState<{ Check?: ComponentType; failed?: boolean; loading?: boolean }>({});
  function openCheck() {
    if (shown.Check || shown.loading) return;
    setShown({ loading: true });
    load().then((m) => setShown({ Check: m.default }), () => setShown({ failed: true }));
  }
  return (
    <details className={styles.large} onToggle={(e) => { if (e.currentTarget.open) openCheck(); }}>
      <summary>{t.open}</summary>
      {shown.Check && <shown.Check />}
      {shown.failed && <>
        <p role="alert">{t.notLoaded}</p>
        <Button tone="quiet" onClick={openCheck}>{t.retry}</Button>
      </>}
    </details>
  );
}
