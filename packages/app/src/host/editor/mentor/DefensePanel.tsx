"use client";

// ED-113 (prototype tools.js "Kostur za obranu"): "Složi iz rada" composes the outline in the browser from
// the work and its thread; the student edits it and copies it. The outline stays on this device only and is
// never sent: nothing here reaches the mentor or the server.
import { ActionRow, Button, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useState } from "react";

import { EMPTY_THREAD, parseThread } from "../left/left-model";
import { useDeviceValue } from "../left/use-left";

import { defenseInputOf, defenseText, parseDefense, type DefenseNode } from "./defense-model";
import {
  clock, EMPTY_ENTRY, EMPTY_REHEARSAL, parseRehearsal, REHEARSAL_MINUTES, rehearsalQuestions, type RehearsalEntry,
} from "./defense-rehearsal-model";
import styles from "./DefensePanel.module.css";
import { mentorCardHr } from "./messages.hr";

const t = mentorCardHr.defense;

type Note = "copied" | "copyFailed" | null;

export function DefensePanel({ workId, doc, onCopy }: {
  /** The key of the left panel's thread (the assignment), so the question is the one the student wrote. */
  workId: string;
  /** The open document at the moment of composing; null while the editor is not ready. */
  doc: () => DefenseNode | null;
  onCopy?: (text: string) => Promise<boolean>;
}) {
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [saved, save] = useDeviceValue("defense", workId, parseDefense, null);
  const [unsaved, setUnsaved] = useState(false);
  const [note, setNote] = useState<Note>(null);

  const keep = (text: string) => { setUnsaved(!save(text)); };
  const make = () => {
    const now = doc();
    if (now === null) return;
    setNote(null);
    keep(defenseText(defenseInputOf(now, thread.question)));
  };
  const copy = async (text: string) => {
    const ok = await (onCopy?.(text) ?? Promise.resolve(false)).catch(() => false);
    setNote(ok ? "copied" : "copyFailed");
  };

  return (
    <div data-defense-panel="">
      <p>{t.intro}</p>
      {saved === null ? <p role="status">{t.empty}</p> : (
        <>
          <TextArea label={t.edit} rows={14} value={saved} onChange={(e) => keep(e.currentTarget.value)} />
          {onCopy && <ActionRow><Button size="dense" tone="secondary" onClick={() => void copy(saved)}>{t.copy}</Button></ActionRow>}
        </>
      )}
      <Button size="dense" tone="quiet" onClick={make}>{saved === null ? t.make : t.remake}</Button>
      {unsaved && <p role="status">{t.unsaved}</p>}
      {note === "copied" && <p role="status">{t.copied}</p>}
      {note === "copyFailed" && <p role="alert">{t.copyFailed}</p>}
      <Rehearsal workId={workId} question={thread.question} doc={doc} />
    </div>
  );
}

const r = t.rehearsal;
const CUSTOM = "\u0000custom";

/** STUDIO-01 (21, 22): pick a question, time the answer, write it down; then a changed assumption and its answer. */
function Rehearsal({ workId, question, doc }: { workId: string; question: string; doc: () => DefenseNode | null }) {
  const [store, saveStore] = useDeviceValue("defense-rehearsal", workId, parseRehearsal, EMPTY_REHEARSAL);
  const [questions] = useState(() => {
    const now = doc();
    return rehearsalQuestions(question, now === null ? [] : defenseInputOf(now, question).hypotheses);
  });
  const [picked, setPicked] = useState(questions[0] ?? CUSTOM);
  const [custom, setCustom] = useState("");
  const [minutes, setMinutes] = useState<number>(REHEARSAL_MINUTES[0]);
  const [left, setLeft] = useState<number>(REHEARSAL_MINUTES[0] * 60);
  const [running, setRunning] = useState(false);
  const [ended, setEnded] = useState(false);
  const [unsaved, setUnsaved] = useState(false);

  // One tick a second while running; the cleanup stops it on stop, on time up and on unmount.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { setLeft((s) => Math.max(0, s - 1)); }, 1000);
    return () => { clearInterval(timer); };
  }, [running]);
  useEffect(() => {
    if (running && left === 0) { setRunning(false); setEnded(true); }
  }, [running, left]);

  const reset = (m: number) => { setRunning(false); setEnded(false); setLeft(m * 60); };
  const current = (picked === CUSTOM ? custom : picked).trim();
  const entry: RehearsalEntry = (current === "" ? undefined : store[current]) ?? EMPTY_ENTRY;
  const change = (patch: Partial<RehearsalEntry>) => {
    if (current === "") return;
    setUnsaved(!saveStore({ ...store, [current]: { ...entry, ...patch } }));
  };
  const field = (label: string, value: string, key: keyof RehearsalEntry) => (
    <TextArea label={label} rows={4} value={value} onChange={(e) => change({ [key]: e.currentTarget.value })} />
  );

  return (
    <section className={styles.rehearsal} data-defense-rehearsal="" aria-label={r.title}>
      <h3>{r.title}</h3>
      <p>{r.intro}</p>
      <Select label={r.question} value={picked} onChange={(e) => setPicked(e.currentTarget.value)}
        options={[...questions.map((q) => ({ value: q, label: q })), { value: CUSTOM, label: r.custom }]} />
      {picked === CUSTOM && <TextField label={r.customField} value={custom} onChange={(e) => setCustom(e.currentTarget.value)} />}
      <Select label={r.minutes} value={String(minutes)} disabled={running}
        onChange={(e) => { const m = Number(e.currentTarget.value); setMinutes(m); reset(m); }}
        options={REHEARSAL_MINUTES.map((m) => ({ value: String(m), label: r.minutesOption.replace("{n}", String(m)) }))} />
      <p className={styles.clock} data-rehearsal-clock="">{r.left}: {clock(left)}</p>
      <ActionRow>
        {running
          ? <Button size="dense" tone="secondary" onClick={() => setRunning(false)}>{r.stop}</Button>
          : <Button size="dense" tone="secondary" disabled={left === 0} onClick={() => { setEnded(false); setRunning(true); }}>{r.start}</Button>}
        <Button size="dense" tone="quiet" onClick={() => reset(minutes)}>{r.again}</Button>
      </ActionRow>
      {/* The end notice is the only live part; typing is never interrupted. */}
      <p role="status">{ended ? r.timeUp : ""}</p>
      {current === "" ? <p>{r.pick}</p> : (
        <>
          {field(r.answer, entry.answer, "answer")}
          <h4>{r.whatIfTitle}</h4>
          {field(r.assumption, entry.assumption, "assumption")}
          {field(r.whatIfAnswer, entry.whatIf, "whatIf")}
          {(entry.answer !== "" || entry.whatIf !== "") && (
            <>
              <h4>{r.original}</h4>
              <p data-rehearsal-original="">{entry.answer === "" ? r.noneYet : entry.answer}</p>
              <h4>{r.newSituation}</h4>
              <p data-rehearsal-new="">{entry.whatIf === "" ? r.noneYet : entry.whatIf}</p>
            </>
          )}
        </>
      )}
      {unsaved && <p role="status">{r.unsaved}</p>}
    </section>
  );
}
