"use client";

// ED-113 (prototype tools.js "Kostur za obranu"): "Složi iz rada" composes the outline in the browser from
// the work and its thread; the student edits it and copies it. The outline stays on this device only and is
// never sent: nothing here reaches the mentor or the server.
import { ActionRow, Button, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { EMPTY_THREAD, parseThread } from "../left/left-model";
import { DefenseSlides } from "../defense-slides/DefenseSlides";
import { useDeviceValue } from "../left/use-left";

import { defenseInputOf, defenseText, parseDefense, type DefenseNode } from "./defense-model";
import {
  clock, EMPTY_ENTRY, EMPTY_REHEARSAL, MAX_QUESTION, MAX_TEXT, parseRehearsal, REHEARSAL_MINUTES, rehearsalOptions, rehearsalQuestions,
  type RehearsalEntry,
} from "./defense-rehearsal-model";
import { DefenseMoments } from "./DefenseMoments";
import styles from "./DefensePanel.module.css";
import { mentorCardHr } from "./messages.hr";

const t = mentorCardHr.defense;

type Note = "copied" | "copyFailed" | null;
/** A question sent to the rehearsal; `n` tells the same question asked again. */
type Asked = { readonly question: string; readonly n: number } | null;

export function DefensePanel({ workId, record, doc, onCopy }: {
  /** The key of the left panel's thread (the assignment), so the question is the one the student wrote. */
  workId: string;
  /** The work whose record gives the moments to rehearse, and its replay page. */
  record?: { documentId: string; replayPage: string };
  /** The open document at the moment of composing; null while the editor is not ready. */
  doc: () => DefenseNode | null;
  onCopy?: (text: string) => Promise<boolean>;
}) {
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [saved, save] = useDeviceValue("defense", workId, parseDefense, null);
  const [unsaved, setUnsaved] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [asked, setAsked] = useState<Asked>(null);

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
      <DefenseSlides key={workId} workId={workId} doc={doc} onCopy={onCopy} />
      {record && <DefenseMoments key={`moments:${record.documentId}`} workId={workId} {...record} onPractise={(question) => setAsked((now) => ({ question, n: (now?.n ?? 0) + 1 }))} />}
      <Rehearsal workId={workId} question={thread.question} doc={doc} asked={asked} />
    </div>
  );
}

const r = t.rehearsal;
const CUSTOM = "\u0000custom";

/** STUDIO-01 (21, 22): pick a question, time the answer, write it down; then a changed assumption and its answer. */
function Rehearsal({ workId, question, doc, asked }: { workId: string; question: string; doc: () => DefenseNode | null; asked: Asked }) {
  const [store, saveStore] = useDeviceValue("defense-rehearsal", workId, parseRehearsal, EMPTY_REHEARSAL);
  const [running, setRunning] = useState(false);
  // Derived again when the work's question changes, when the timer starts or stops and when an answer is saved
  // (the document has no change signal here), so a new hypothesis or a changed question is offered; never on a tick.
  const derived = useMemo(() => {
    const now = doc();
    return rehearsalQuestions(question, now === null ? [] : defenseInputOf(now, question).hypotheses);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question, running, store]);
  // Questions the student wrote and saved earlier stay pickable after a reload.
  const questions = useMemo(() => rehearsalOptions(asked === null ? derived : [...derived, asked.question], store), [derived, store, asked]);
  const [pickedRaw, setPicked] = useState(questions[0] ?? CUSTOM);
  const picked = pickedRaw === CUSTOM || questions.includes(pickedRaw) ? pickedRaw : (questions[0] ?? CUSTOM);
  const [custom, setCustom] = useState("");
  const [minutes, setMinutes] = useState<number>(REHEARSAL_MINUTES[0]);
  const [left, setLeft] = useState<number>(REHEARSAL_MINUTES[0] * 60);
  const [ended, setEnded] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  // The moment the rehearsal ends, taken when it starts: the time left is read from the clock, so a blocked
  // page or a sleeping computer cannot leave the display behind.
  const endAt = useRef(0);
  const remaining = () => Math.max(0, Math.ceil((endAt.current - Date.now()) / 1000));

  // A check four times a second while running; the cleanup stops it on stop, on time up and on unmount.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => { setLeft(remaining()); }, 250);
    return () => { clearInterval(timer); };
  }, [running]);
  const begin = () => { endAt.current = Date.now() + left * 1000; setEnded(false); setRunning(true); };
  const pause = () => { setLeft(remaining()); setRunning(false); };
  useEffect(() => {
    if (running && left === 0) { setRunning(false); setEnded(true); }
  }, [running, left]);

  const section = useRef<HTMLElement>(null);
  // A moment sent from the list: its question is picked and the timer waits at its full length.
  useEffect(() => {
    if (asked === null) return;
    setPicked(asked.question);
    reset(minutes);
    section.current?.scrollIntoView?.({ block: "nearest" });
    section.current?.querySelector("select")?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asked]);

  const reset = (m: number) => { setRunning(false); setEnded(false); setLeft(m * 60); };
  const current = (picked === CUSTOM ? custom : picked).trim();
  const entry: RehearsalEntry = (current === "" ? undefined : store[current]) ?? EMPTY_ENTRY;
  const change = (patch: Partial<RehearsalEntry>) => {
    if (current === "") return;
    if (current.length > MAX_QUESTION) return setUnsaved(true);
    setUnsaved(!saveStore({ ...store, [current]: { ...entry, ...patch } }));
  };
  const field = (label: string, value: string, key: keyof RehearsalEntry) => (
    <TextArea label={label} rows={4} value={value} maxLength={MAX_TEXT}
      hint={value.length >= MAX_TEXT * 0.9 ? r.counter.replace("{n}", String(value.length)).replace("{max}", String(MAX_TEXT)) : undefined} onChange={(e) => change({ [key]: e.currentTarget.value })} />
  );

  return (
    <section ref={section} className={styles.rehearsal} data-defense-rehearsal="" aria-label={r.title}>
      <h3>{r.title}</h3>
      <p>{r.intro}</p>
      <Select label={r.question} value={picked} onChange={(e) => setPicked(e.currentTarget.value)}
        options={[...questions.map((q) => ({ value: q, label: q })), { value: CUSTOM, label: r.custom }]} />
      {picked === CUSTOM && <TextField label={r.customField} value={custom} maxLength={2000} onChange={(e) => setCustom(e.currentTarget.value)} />}
      <Select label={r.minutes} value={String(minutes)} disabled={running}
        onChange={(e) => { const m = Number(e.currentTarget.value); setMinutes(m); reset(m); }}
        options={REHEARSAL_MINUTES.map((m) => ({ value: String(m), label: r.minutesOption.replace("{n}", String(m)) }))} />
      <p className={styles.clock} data-rehearsal-clock="">{r.left}: {clock(left)}</p>
      <ActionRow>
        {running
          ? <Button size="dense" tone="secondary" onClick={pause}>{r.stop}</Button>
          : <Button size="dense" tone="secondary" disabled={left === 0} onClick={begin}>{r.start}</Button>}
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
