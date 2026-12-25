"use client";

import { useEffect, useState } from "react";

import { submitText as t } from "./messages.hr";
import { timeLeft } from "./time-left";
import styles from "../steps/flow.module.css";

/** The time left as the large figure of step 4. It is read again every half minute, without announcing itself. */
export default function TimeLeft({ dueAt }: { dueAt: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  const left = timeLeft(dueAt, now);
  if (left === null) return null;
  return (
    <p className={styles.countdown}>
      <span>{t.timeLeft}</span>
      <b>{left.value}</b> <strong>{left.unit}</strong>{left.rest !== null && <> {t.timeLeftAnd} {left.rest}</>}
    </p>
  );
}
