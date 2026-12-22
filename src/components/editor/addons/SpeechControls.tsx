"use client";

import { useEffect, useState } from "react";
import { Button } from "@ductura/ui";

import { addonsMessages as t } from "./messages.hr";
import styles from "./SpeechControls.module.css";
import { dictationAvailable, readAloud, speechSupport, startDictation, stopReading, type DictationEnd } from "./speech";

type Props = {
  /** Text to read: the selection, else the current paragraph. */
  getText: () => string;
};

/** Reading aloud. Dictation is not offered until it has our own source (DIKTAT-GOVOR-WEB-LOGIKA). */
export function SpeechControls({ getText }: Props) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => { setSupported(speechSupport().reading); return () => { stopReading(); }; }, []);
  if (supported === null) return null;
  if (!supported) return <p role="status" className={styles.error}>{t.unsupported}</p>;

  const toggleReading = () => {
    if (reading) { stopReading(); return setReading(false); }
    setReading(readAloud(getText(), () => setReading(false)));
    setNote(getText().trim() ? "" : t.readEmpty);
  };

  return (
    <div role="group" aria-label={t.local}>
      <Button tone="quiet" aria-pressed={reading} onClick={toggleReading}>{reading ? t.readStop : t.read}</Button>
      <p role="status">{note}</p>
    </div>
  );
}
