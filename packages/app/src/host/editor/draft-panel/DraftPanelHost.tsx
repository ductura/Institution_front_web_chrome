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

import {
  draftRows, dragSteps, EMPTY_PLAN, loadNotes, MAX_DEFINITION_LENGTH, MAX_NOTE_LENGTH, MAX_PLAN_ITEMS, MAX_QUESTION_LENGTH, MAX_TERM_LENGTH, countCutNotes, documentIdOfWorkPartsKey,
  threadRows, withoutTerm, withPurpose, withQuestion, withTerm, type DraftPlan, type NoteStorage, type TermKind,
} from "./draft-model";
import { draftHr as t } from "./messages.hr";
import { unsavedPlans } from "./unsaved-plans";
import { createPlanApi, type PlanApi, type PlanWrite } from "./plan-api";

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

// Pending writes per work, shared by every panel instance: the dialog is unmounted on close, its PUT is not.
const inflight = new Map<string, Promise<unknown>>();
function queueWrite(documentId: string, task: () => Promise<PlanWrite>): Promise<PlanWrite> {
  const run = (inflight.get(documentId) ?? Promise.resolve()).then(task, task);
  inflight.set(documentId, run);
  const clear = () => { if (inflight.get(documentId) === run) inflight.delete(documentId); };
  run.then(clear, clear);
  return run;
}
function waitForWrites(documentId: string): Promise<unknown> {
  return (inflight.get(documentId) ?? Promise.resolve()).catch(() => undefined);
}

type Load = "loading" | "ready" | "signedOut" | "unavailable";
type Save = "idle" | "saving" | "saved" | "failed" | "signedOut";

type HostProps = { editor: TocEditor | null; storage?: NoteStorage | null; plans?: PlanApi } & (
  | { workId: string; documentId?: undefined; legacyKey?: undefined }
  | { workId?: undefined; documentId: string | null; legacyKey?: string }
);

/** `workId` is the editor's work-parts key (the caller's old prop): the document id and the old local-notes key come from it. */
export function DraftPanelHost(props: HostProps) {
  const { editor, storage, plans } = props;
  const documentId = props.workId !== undefined ? documentIdOfWorkPartsKey(props.workId) : props.documentId;
  const legacyKey = props.workId !== undefined ? props.workId : props.legacyKey;
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const api = useMemo(() => plans ?? createPlanApi(), [plans]);
  const [plan, setPlan] = useState<DraftPlan>(EMPTY_PLAN);
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [save, setSave] = useState<Save>("idle");
  const [dragging, setDragging] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [draft, setDraft] = useState<{ term: string; definition: string; kind: TermKind }>({ term: "", definition: "", kind: "term" });
  const [draftError, setDraftError] = useState(false);
  const [purposeError, setPurposeError] = useState(false);
  const [cutNotes, setCutNotes] = useState(0);
  const noteStore = storage === undefined ? browserStorage() : storage;
  const keys = toc.entries.map((e) => e.key);
  const keysRef = useRef<readonly string[]>(keys);
  keysRef.current = keys;
  const latest = useRef<DraftPlan>(EMPTY_PLAN);
  const dirty = useRef(false);

  // Writes of one work are queued outside this instance (see `queueWrite`), so a panel reopened
  // before the last PUT ended neither reads the old plan nor overwrites the newer one.
  const flush = useCallback(async (): Promise<PlanWrite | null> => {
    if (documentId === null) return null;
    dirty.current = false;
    setSave("saving");
    const result = await queueWrite(documentId, async () => {
      const sent = latest.current;
      const answer = await api.write(documentId, sent, keysRef.current.length === 0 ? undefined : keysRef.current).catch((): PlanWrite => "unavailable");
      if (answer === "saved") unsavedPlans.delete(documentId);
      else unsavedPlans.set(documentId, sent);
      return answer;
    });
    setSave(result === "saved" ? "saved" : result === "signedOut" ? "signedOut" : "failed");
    return result;
  }, [api, documentId]);

  const commit = useCallback((next: DraftPlan, write: boolean) => {
    latest.current = next;
    setPlan(next);
    if (write) void flush();
    else dirty.current = true;
  }, [flush]);

  // Closing the dialog unmounts a focused field without a blur: write what is still pending.
  useEffect(() => () => { if (dirty.current) void flush(); }, [flush]);

  useEffect(() => {
    if (documentId === null) return undefined;
    let active = true;
    setLoad("loading");
    void waitForWrites(documentId).then(() => api.read(documentId)).then((answer) => {
      if (!active) return;
      if (answer.kind !== "ready") { setLoad(answer.kind); return; }
      const kept = unsavedPlans.get(documentId);
      if (kept) {
        latest.current = kept;
        setPlan(kept);
        setSave("failed");
        setLoad("ready");
        return;
      }
      let next = answer.plan;
      // Notes kept in this browser before the plan lived on the server move over once, into an empty plan,
      // and a marker is kept once the server holds the plan, so a plan emptied on purpose stays empty.
      const marker = migratedKey(documentId);
      const done = readMarker(noteStore, marker);
      const empty = next.question === null && next.terms.length === 0 && Object.keys(next.purposes).length === 0;
      const old = empty && !done ? loadNotes(noteStore, legacyKey ?? documentId) : {};
      const local = Object.keys(old).length > 0 || legacyKey === undefined ? old : loadNotes(noteStore, documentId);
      const moved = !done && empty && Object.keys(local).length > 0;
      if (moved) { next = { ...next, purposes: local }; setCutNotes(Math.max(countCutNotes(noteStore, legacyKey ?? documentId), countCutNotes(noteStore, documentId))); }
      latest.current = next;
      setPlan(next);
      setLoad("ready");
      if (moved) void flush().then((result) => { if (result === "saved") writeMarker(noteStore, marker); });
      else if (!done) writeMarker(noteStore, marker);
    }).catch(() => { if (active) setLoad("unavailable"); });
    return () => { active = false; };
  }, [api, documentId, legacyKey, noteStore, attempt, flush]);

  const rows = draftRows(toc.entries, plan.purposes);
  const move = (key: string, direction: "up" | "down", times = 1) => {
    if (!editor) return;
    let done = false;
    for (let i = 0; i < times; i += 1) done = moveChapterInEditor(editor, direction, key) || done;
    if (done) setAnnounce(t.moved);
  };
  const editable = toc.editable && editor !== null;
  const thread = threadRows(toc.entries, plan);

  if (documentId === null) return <p data-draft-panel="">{t.noWork}</p>;
  if (load === "loading") return <p data-draft-panel="" role="status">{t.loading}</p>;
  if (load !== "ready") {
    return (
      <section data-draft-panel="" aria-label={t.label}>
        <p role="alert">{load === "signedOut" ? t.signedOut : t.unavailable}</p>
        {load === "unavailable" && <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>}
      </section>
    );
  }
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
            <TextArea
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
              onBlur={() => { void flush(); }}
            />
          </li>
        ))}
      </ol>
      <section data-draft-thread="" aria-label={t.threadHeading}>
        <h3>{t.threadHeading}</h3>
        <TextField
          label={t.questionLabel}
          hint={t.questionHint}
          maxLength={MAX_QUESTION_LENGTH}
          value={plan.question ?? ""}
          onChange={(e) => commit(withQuestion(plan, e.target.value), false)}
          onBlur={() => { void flush(); }}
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
      {save === "failed" && (
        <p role="alert">{t.saveFailed} <Button tone="quiet" onClick={() => { void flush(); }}>{t.saveRetry}</Button></p>
      )}
      {save === "signedOut" && <p role="alert">{t.signedOut}</p>}
      <p role="status">{save === "saving" ? t.saving : save === "saved" ? t.saved : announce}</p>
    </section>
  );
}
