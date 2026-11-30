"use client";

// WEB-1609 (M5.14a-c, D-234): the "Struktura" card of the Draft panel. Chapters
// are listed from the live projection; a chapter moves by dragging it onto a
// sibling, by its buttons or by Alt+Shift+↑/↓ (focus on its row). A note per
// chapter is the student's alone: it stays beside the work and is never part
// of the document, the export or a submission. F4-PM2-R15 (M5.14b/c): the plan
// (question, chapter purposes, glossary) is kept on the server by work.plan.get/put;
// the Nit and Pojmovnik views read the same plan.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { createTocStore, EMPTY_TOC, goToHeading, moveChapterInEditor, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";
import { Button, Select, TextArea, TextField } from "@ductura/ui";
import { useLocalSignedOut } from "@/components/editor/LocalDocument";

import {
  draftRows, dragSteps, EMPTY_PLAN, loadNotes, MAX_DEFINITION_LENGTH, MAX_NOTE_LENGTH, MAX_PLAN_ITEMS, MAX_QUESTION_LENGTH, MAX_TERM_LENGTH, countCutNotes, documentIdOfWorkPartsKey,
  mergePlan, planOverflow, samePlan, splitOldNotes, threadRows, withoutTerm, withPurpose, withQuestion, withTerm, type DraftPlan, type NoteStorage, type TermKind,
} from "./draft-model";
import { draftHr as t } from "./messages.hr";
import { currentOwner, unsavedPlans } from "./unsaved-plans";
import { openWriteSession } from "./write-session";
import { createPlanApi, type PlanApi, type PlanWrite } from "./plan-api";
import { tabWrites, type WriteQueue } from "./plan-writes";

function browserStorage(): NoteStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

const migratedKey = (documentId: string) => `ductura.draft-notes-migrated.${documentId}`;
function readMarker(storage: NoteStorage | null, key: string): boolean {
  try { return storage?.getItem(key) === "1"; } catch { return false; }
}
function writeMarker(storage: NoteStorage | null, key: string): void {
  try { storage?.setItem(key, "1"); } catch { /* no storage: the import may repeat, never lose data */ }
}

type Load = "loading" | "ready" | "signedOut" | "unavailable";
type Save = "idle" | "saving" | "saved" | "failed" | "overTerms" | "overPurposes";
// A write that was not sent because the merged plan is beyond the server's 200 (see `planOverflow`).
type Flush = PlanWrite | "overTerms" | "overPurposes";
const overSave = (plan: DraftPlan): "overTerms" | "overPurposes" | null => {
  const over = planOverflow(plan);
  return over === null ? null : over === "terms" ? "overTerms" : "overPurposes";
};
const EMPTY_DRAFT = { term: "", definition: "", kind: "term" as TermKind };

type HostProps = { editor: TocEditor | null; storage?: NoteStorage | null; plans?: PlanApi; writes?: WriteQueue } & (
  | { workId: string; documentId?: undefined; legacyKey?: undefined }
  | { workId?: undefined; documentId: string | null; legacyKey?: string }
);

/** `workId` is the editor's work-parts key (the caller's old prop): the document id and the old local-notes key come from it. */
export function DraftPanelHost(props: HostProps) {
  const { editor, storage, plans } = props;
  const writes = props.writes ?? tabWrites;
  const documentId = props.workId !== undefined ? documentIdOfWorkPartsKey(props.workId) : props.documentId;
  const legacyKey = props.workId !== undefined ? props.workId : props.legacyKey;
  // D-118: once the session ended, here or in another tab, the plan of this person is dropped at once.
  const sessionEnded = useLocalSignedOut();
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const api = useMemo(() => plans ?? createPlanApi(), [plans]);
  const [plan, setPlan] = useState<DraftPlan>(EMPTY_PLAN);
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [save, setSave] = useState<Save>("idle");
  const [refused, setRefused] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [draft, setDraft] = useState<{ term: string; definition: string; kind: TermKind }>(EMPTY_DRAFT);
  const [draftError, setDraftError] = useState(false);
  const [purposeError, setPurposeError] = useState(false);
  const [cutNotes, setCutNotes] = useState(0);
  const [leftover, setLeftover] = useState<readonly [string, string][]>([]);
  const noteStore = storage === undefined ? browserStorage() : storage;
  const keys = toc.entries.map((e) => e.key);
  const keysRef = useRef<readonly string[]>(keys);
  keysRef.current = keys;
  const latest = useRef<DraftPlan>(EMPTY_PLAN);
  // The plan as the server last gave or took it here: what this view changed is `latest` against it.
  const base = useRef<DraftPlan>(EMPTY_PLAN);
  const dirty = useRef(false);
  const ended = useRef(false);
  // Aborted when the session ends: a read or a PUT still on its way is cut off, and none is started after it.
  const stopped = useRef(new AbortController());
  // The work this panel shows now: a write of the previous work that ends later never lands on this one.
  const shown = useRef(documentId);
  shown.current = documentId;
  // The session this panel opened under: every write of its plan belongs to it, even one that ends after the dialog
  // closed. A write whose session is no longer the browser's live one sends and keeps nothing (write-session.ts).
  const [owner] = useState(currentOwner);

  const end = useCallback(() => {
    ended.current = true;
    stopped.current.abort();
    dirty.current = false;
    latest.current = EMPTY_PLAN;
    base.current = EMPTY_PLAN;
    unsavedPlans.clear();
    setPlan(EMPTY_PLAN);
    setLeftover([]);
    setCutNotes(0);
    setDraft(EMPTY_DRAFT);
    setRefused(true);
  }, []);
  useEffect(() => { if (sessionEnded) end(); }, [sessionEnded, end]);

  // Writes of one work are queued outside this instance and, across tabs, under one Web Lock (plan-writes.ts), so a
  // panel reopened before the last PUT ended neither reads the old plan nor overwrites the newer one, and two tabs
  // never interleave their read and write. Each write first reads the plan the server holds now and puts only this
  // view's changes over it (`mergePlan`), so another tab keeps its newer edits. A merged plan beyond the server's
  // 200 is not sent (it would be cut): it is shown with what came from elsewhere, kept, and the panel says why.
  const flush = useCallback(async (): Promise<Flush | null> => {
    if (documentId === null || ended.current) return null;
    dirty.current = false;
    setSave("saving");
    const asked = { plan: latest.current, base: base.current };
    const stop = stopped.current.signal;
    const result = await writes.run(documentId, async (): Promise<Flush | null> => {
      // The queue outlives this panel: the session is watched here, not by the panel, so a dialog closed before a
      // sign-out in another tab cannot let this write go on after it (write-session.ts).
      const session = openWriteSession(owner, stop);
      try {
        const live = () => !ended.current && session.alive();
        if (!live()) return null;
        const here = () => live() && shown.current === documentId;
        // The newest plan of this work when the write starts; if the panel moved on to another work, the one asked for.
        const sent = here() ? latest.current : asked.plan;
        const from = here() ? base.current : asked.base;
        const keep = () => { if (live()) unsavedPlans.set(documentId, { plan: here() ? latest.current : sent, base: from }, owner); };
        const now = await api.read(documentId, session.signal).catch(() => ({ kind: "unavailable" }) as const);
        // The session may have ended while the read was on its way: the plan of that session is neither shown nor sent.
        if (!live()) return null;
        if (now.kind !== "ready") { if (now.kind === "unavailable") keep(); return now.kind; }
        const merged = samePlan(now.plan, from) ? sent : mergePlan(from, sent, now.plan);
        const over = overSave(merged);
        if (over !== null) {
          if (!here()) { unsavedPlans.set(documentId, { plan: merged, base: now.plan }, owner); return null; }
          // What came from elsewhere is now this view's base; this view's changes stay pending over it.
          base.current = now.plan;
          latest.current = latest.current === sent ? merged : mergePlan(sent, latest.current, merged);
          setPlan(latest.current);
          unsavedPlans.set(documentId, { plan: latest.current, base: now.plan }, owner);
          return over;
        }
        // Checked once more right before sending: nothing of an ended session is put on the server.
        if (!live()) return null;
        const answer = await api.write(documentId, merged, keysRef.current.length === 0 ? undefined : keysRef.current, session.signal).catch((): PlanWrite => "unavailable");
        if (!live()) return null;
        if (answer !== "saved") { if (answer === "unavailable") keep(); return answer; }
        if (!here()) { unsavedPlans.delete(documentId, owner); writeMarker(noteStore, migratedKey(documentId)); return null; }
        // The server holds a plan written here: old browser notes never come back into it (a plan emptied on purpose stays empty).
        writeMarker(noteStore, migratedKey(documentId));
        base.current = merged;
        latest.current = latest.current === sent ? merged : mergePlan(sent, latest.current, merged);
        setPlan(latest.current);
        if (latest.current === merged) unsavedPlans.delete(documentId, owner);
        else unsavedPlans.set(documentId, { plan: latest.current, base: merged }, owner);
        return answer;
      } finally {
        session.close();
      }
    }).catch((): Flush => "unavailable");
    if (result === "signedOut") end();
    else if (result !== null && shown.current === documentId) setSave(result === "saved" ? "saved" : result === "unavailable" ? "failed" : result);
    return result;
  }, [api, documentId, noteStore, end, writes, owner]);

  const commit = useCallback((next: DraftPlan, write: boolean) => {
    if (ended.current) return;
    latest.current = next;
    setPlan(next);
    // Kept at every change (this tab's sessionStorage), so a reload or a closed dialog before the write loses nothing.
    if (documentId !== null) unsavedPlans.set(documentId, { plan: next, base: base.current }, owner);
    if (write) void flush();
    else dirty.current = true;
  }, [flush, documentId, owner]);
  // A field left without a change sends nothing: viewing the plan never writes an older copy over a newer one.
  const flushIfChanged = () => { if (dirty.current) void flush(); };

  // Closing the dialog unmounts a focused field without a blur: write what is still pending.
  useEffect(() => () => { if (dirty.current) void flush(); }, [flush]);

  // Leaving the page: a hidden tab writes what is pending. While a change is not on the server the browser asks first;
  // that guard lives with the store of unsaved plans (unsaved-plans.ts), so it outlives this panel. Back online, a
  // kept change is written again (a plan beyond the limit is not: it waits for the student to make room).
  const loaded = useRef(false);
  loaded.current = load === "ready";
  useEffect(() => {
    if (documentId === null) return undefined;
    const hidden = () => { if (document.visibilityState === "hidden" && dirty.current) void flush(); };
    const online = () => {
      if (!ended.current && loaded.current && unsavedPlans.has(documentId) && overSave(latest.current) === null) void flush();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", hidden);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", hidden);
      window.removeEventListener("online", online);
    };
  }, [documentId, flush]);

  useEffect(() => {
    if (documentId === null || sessionEnded) return undefined;
    let active = true;
    setLoad("loading");
    void writes.settled(documentId).then(() => api.read(documentId, stopped.current.signal)).then((answer) => {
      if (!active || ended.current) return;
      if (answer.kind !== "ready") {
        if (answer.kind === "signedOut") end();
        setLoad(answer.kind);
        return;
      }
      // Notes kept in this browser before the plan lived on the server.
      const first = loadNotes(noteStore, legacyKey ?? documentId);
      const local = Object.keys(first).length > 0 || legacyKey === undefined ? first : loadNotes(noteStore, documentId);
      const kept = unsavedPlans.get(documentId);
      let next = kept ? kept.plan : answer.plan;
      base.current = kept ? kept.base : answer.plan;
      // They move over once, into an empty plan, and a marker is kept once the server holds a plan written here.
      const marker = migratedKey(documentId);
      const done = readMarker(noteStore, marker);
      const empty = next.question === null && next.terms.length === 0 && Object.keys(next.purposes).length === 0;
      const moved = !kept && !done && empty && Object.keys(local).length > 0;
      if (moved) {
        next = { ...next, purposes: splitOldNotes(local, keysRef.current).moved };
        setCutNotes(Math.max(countCutNotes(noteStore, legacyKey ?? documentId), countCutNotes(noteStore, documentId)));
      }
      // Beyond the server's 200, old notes not in the plan are listed (never dropped silently) on every opening.
      setLeftover(Object.keys(local).length > MAX_PLAN_ITEMS ? Object.entries(local).filter(([k]) => !(k in next.purposes)) : []);
      latest.current = next;
      setPlan(next);
      setLoad("ready");
      if (kept) setSave(overSave(kept.plan) ?? "failed");
      else if (moved) commit(next, true);
      else if (!done) writeMarker(noteStore, marker);
    }).catch(() => { if (active) setLoad("unavailable"); });
    return () => { active = false; };
  }, [api, documentId, legacyKey, noteStore, attempt, sessionEnded, end, commit, writes]);

  const rows = draftRows(toc.entries, plan.purposes);
  const move = (key: string, direction: "up" | "down", times = 1) => {
    if (!editor) return;
    let done = false;
    for (let i = 0; i < times; i += 1) done = moveChapterInEditor(editor, direction, key) || done;
    if (done) setAnnounce(t.moved);
  };
  const editable = toc.editable && editor !== null;
  const thread = threadRows(toc.entries, plan);

  if (sessionEnded || refused) return <p data-draft-panel="" role="alert">{t.signedOut}</p>;
  if (documentId === null) return <p data-draft-panel="">{t.noWork}</p>;
  // The chapters, their order and the way to them come from the editor alone: they stay usable while the plan
  // (purposes, Nit, Pojmovnik) is loading or cannot be read; only the plan's own fields wait for the server.
  const ready = load === "ready";
  const addTerm = () => {
    const next = withTerm(plan, draft);
    if (next === plan) { setDraftError(true); return; }
    if (plan.terms.length >= MAX_PLAN_ITEMS && next.terms.length > plan.terms.length) { setDraftError(true); return; }
    setDraftError(false);
    setDraft({ term: "", definition: "", kind: draft.kind });
    commit(next, true);
  };

  return (
    <section data-draft-panel="" aria-label={t.label}>
      {rows.length === 0 ? <p>{t.empty}</p> : <p>{t.dragHint}</p>}
      <ol>
        {rows.map((row, i) => (
          <li
            key={row.key}
            data-chapter={row.key}
            data-level={row.level}
            draggable={editable}
            onDragStart={() => setDragging(row.key)}
            onDragEnd={() => setDragging(null)}
            onDragOver={(e) => { if (editable && dragging) e.preventDefault(); }}
            onDrop={(e) => {
              e.preventDefault();
              const steps = dragging ? dragSteps(toc.entries, dragging, row.key) : null;
              if (dragging && steps) move(dragging, steps.direction, steps.times);
              setDragging(null);
            }}
            onKeyDown={(e) => {
              if (!editable || !e.altKey || !e.shiftKey || e.target !== e.currentTarget) return;
              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                e.preventDefault();
                move(row.key, e.key === "ArrowUp" ? "up" : "down");
              }
            }}
            tabIndex={0}
            aria-label={`${row.number}. ${row.title === "" ? t.untitled : row.title}`}
          >
            <button type="button" onClick={() => { if (editor) goToHeading(editor, row.key); }}>
              {row.number}. {row.title === "" ? t.untitled : row.title}
            </button>
            {editable ? (
              <span role="group" aria-label={t.drag}>
                <Button tone="quiet" disabled={i === 0} aria-keyshortcuts="Alt+Shift+ArrowUp" onClick={() => move(row.key, "up")}>{t.moveUp}</Button>
                <Button tone="quiet" disabled={i === rows.length - 1} aria-keyshortcuts="Alt+Shift+ArrowDown" onClick={() => move(row.key, "down")}>{t.moveDown}</Button>
              </span>
            ) : null}
            {ready ? <TextArea
              label={t.noteLabel}
              hint={t.noteHint}
              placeholder={t.notePlaceholder}
              maxLength={MAX_NOTE_LENGTH}
              value={plan.purposes[row.key] ?? ""}
              onChange={(e) => {
                const next = withPurpose(plan, row.key, e.target.value, keys);
                const refused = next === plan && e.target.value.trim() !== "" && !(row.key in plan.purposes);
                setPurposeError(refused);
                if (!refused) commit(next, false);
              }}
              onBlur={flushIfChanged}
            /> : null}
          </li>
        ))}
      </ol>
      {load === "loading" ? <p role="status">{t.loading}</p> : null}
      {load === "unavailable" ? (
        <section data-draft-plan-unavailable="">
          <p role="alert">{t.unavailable}</p>
          <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>
        </section>
      ) : null}
      {ready ? <>
      <section data-draft-thread="" aria-label={t.threadHeading}>
        <h3>{t.threadHeading}</h3>
        <TextField
          label={t.questionLabel}
          hint={t.questionHint}
          maxLength={MAX_QUESTION_LENGTH}
          value={plan.question ?? ""}
          onChange={(e) => commit(withQuestion(plan, e.target.value), false)}
          onBlur={flushIfChanged}
        />
        {thread.length === 0 ? <p>{t.threadEmpty}</p> : (
          <ol>
            {thread.map((r) => <li key={r.key} data-thread-chapter={r.key}>{r.number}. {r.title === "" ? t.untitled : r.title}: {r.purpose}</li>)}
          </ol>
        )}
      </section>
      <section data-draft-glossary="" aria-label={t.glossaryHeading}>
        <h3>{t.glossaryHeading}</h3>
        {plan.terms.length === 0 ? <p>{t.glossaryEmpty}</p> : (
          <ul>
            {plan.terms.map((x) => (
              <li key={`${x.kind}:${x.term}`}>
                <strong>{x.term}</strong> ({x.kind === "abbreviation" ? t.kindAbbreviation : t.kindTerm}): {x.definition}
                <Button tone="quiet" aria-label={`${t.removeTerm}: ${x.term}`} onClick={() => commit(withoutTerm(plan, x.kind, x.term), true)}>{t.removeTerm}</Button>
              </li>
            ))}
          </ul>
        )}
        <TextField label={t.termLabel} maxLength={MAX_TERM_LENGTH} value={draft.term} onChange={(e) => setDraft({ ...draft, term: e.target.value })} />
        <TextArea label={t.definitionLabel} maxLength={MAX_DEFINITION_LENGTH} value={draft.definition} onChange={(e) => setDraft({ ...draft, definition: e.target.value })} />
        <Select label={t.kindLabel} value={draft.kind} options={[{ value: "term", label: t.kindTerm }, { value: "abbreviation", label: t.kindAbbreviation }]}
          onChange={(e) => setDraft({ ...draft, kind: e.target.value === "abbreviation" ? "abbreviation" : "term" })} />
        {draftError && <p role="alert">{plan.terms.length >= MAX_PLAN_ITEMS ? t.termLimit : t.termIncomplete}</p>}
        <Button onClick={addTerm}>{t.addTerm}</Button>
      </section>
      {purposeError && <p role="alert">{t.purposeLimit}</p>}
      {cutNotes > 0 && <p role="status">{t.cutNotes(cutNotes)}</p>}
      {leftover.length > 0 && (
        <section data-draft-leftover="" aria-label={t.leftoverHeading}>
          <h3>{t.leftoverHeading}</h3>
          <p role="status">{t.leftover(leftover.length)}</p>
          <ul>
            {leftover.map(([key, text]) => (
              <li key={key}>
                {text}
                <Button tone="quiet" aria-label={`${t.leftoverMove}: ${text}`} onClick={() => {
                  const next = withPurpose(plan, key, text, keys);
                  if (next === plan) { setPurposeError(true); return; }
                  setPurposeError(false);
                  setLeftover(leftover.filter(([k]) => k !== key));
                  commit(next, true);
                }}>{t.leftoverMove}</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(save === "failed" || save === "overTerms" || save === "overPurposes") && (
        <p role="alert">
          {save === "failed" ? t.saveFailed : save === "overTerms" ? t.overTerms : t.overPurposes}{" "}
          <Button tone="quiet" onClick={() => { void flush(); }}>{t.saveRetry}</Button>
        </p>
      )}
      </> : null}
      <p role="status">{ready && save === "saving" ? t.saving : ready && save === "saved" ? t.saved : announce}</p>
    </section>
  );
}
