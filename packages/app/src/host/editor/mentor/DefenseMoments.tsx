"use client";

// R-15: the student prepares for the defence on moments of their own work: look at one in the replay, rehearse it with the timer
// below, tick it. The record is read only when asked for.
import { ActionRow, Button, Checkbox } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { fetchProcessSummary } from "../../../../../../src/client/process-summary.ts";
import { readOwnVersions } from "../../../../../../src/client/time-machine.ts";
import { useDeviceValue } from "../left/use-left";
import { momentsHr as t } from "./defense-moments.messages.hr";
import { momentsOf, momentTime, parseReady, type Moment } from "./defense-moments-model";
import styles from "./DefensePanel.module.css";

type Read = { kind: "idle" | "loading" | "unavailable" } | { kind: "ready"; moments: readonly Moment[]; versions: boolean };
const NONE: readonly string[] = [];

export function DefenseMoments({ workId, documentId, replayPage, onPractise }: {
  workId: string; documentId: string; replayPage: string; onPractise: (question: string) => void;
}) {
  const [read, setRead] = useState<Read>({ kind: "idle" });
  const [ready, saveReady] = useDeviceValue("defense-moments", workId, parseReady, NONE);
  const [unsaved, setUnsaved] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const load = async () => {
    setRead({ kind: "loading" });
    const [summary, versions] = await Promise.all([fetchProcessSummary(documentId), readOwnVersions(documentId)]);
    if (!live.current) return;
    setRead(summary.kind !== "ok" ? { kind: "unavailable" }
      : { kind: "ready", versions: versions.kind === "ready", moments: momentsOf(summary.summary, versions.kind === "ready" ? versions.versions : [], replayPage) });
  };
  const moments = read.kind === "ready" ? read.moments : [];
  const tick = (key: string) => setUnsaved(!saveReady(ready.includes(key) ? ready.filter((k) => k !== key) : [...ready, key]));
  return (
    <section className={styles.rehearsal} data-defense-moments="" aria-label={t.title}>
      <h3>{t.title}</h3>
      <p>{t.intro}</p>
      {read.kind !== "ready" && <Button size="dense" tone="secondary" busy={read.kind === "loading"} onClick={() => void load()}>{read.kind === "unavailable" ? t.retry : t.load}</Button>}
      <p role="status">{read.kind === "loading" ? t.loading : read.kind === "unavailable" ? t.unavailable
        : read.kind === "ready" ? moments.length === 0 ? t.empty : t.progress(moments.filter((m) => ready.includes(m.key)).length, moments.length) : ""}</p>
      {moments.length > 0 && <ul className={styles.moments}>{moments.map((m) => {
        const at = momentTime(m.at);
        return (
          <li key={m.key}>
            <Checkbox label={m.what} hint={at} checked={ready.includes(m.key)} onChange={() => tick(m.key)} />
            <ActionRow>
              <Button size="dense" tone="quiet" aria-label={t.practiseOf(m.what, at)} onClick={() => onPractise(m.question)}>{t.practise}</Button>
              {m.href !== null && <a href={m.href} aria-label={t.lookAt(m.what, at)}>{t.look}</a>}
            </ActionRow>
          </li>
        );
      })}</ul>}
      {read.kind === "ready" && !read.versions && <p role="status">{t.noVersions}</p>}
      {unsaved && <p role="status">{t.unsaved}</p>}
    </section>
  );
}
