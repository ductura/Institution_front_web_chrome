"use client";

// ED-POB-59: a quiet note every so many minutes while the work is open. Only a timer on this device: nothing is
// measured about the writing, stored or sent.
import { useEffect, useState } from "react";

import { Button } from "@ductura/ui";

import { readingSettingsHr as t } from "../reading-settings/messages.hr";
import styles from "./BreakReminder.module.css";

export default function BreakReminder({ minutes }: { minutes: number }) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (due) return;
    const timer = window.setTimeout(() => setDue(true), minutes * 60000);
    return () => window.clearTimeout(timer);
  }, [due, minutes]);
  return (
    <div role="status" className={due ? styles.note : undefined}>
      {due && <><span>{t.pause.text(minutes)}</span><Button tone="quiet" aria-label={t.pause.ok} onClick={() => setDue(false)}>{t.pause.ok}</Button></>}
    </div>
  );
}
