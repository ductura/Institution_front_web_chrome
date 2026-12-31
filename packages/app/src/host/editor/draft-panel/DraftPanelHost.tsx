"use client";

// WEB-1609 (M5.14a-c, D-234): the "Struktura" card of the Draft panel. Chapters
// are listed from the live projection; a chapter moves by dragging it onto a
// sibling, by its buttons or by Alt+Shift+↑/↓ (focus on its row). A note per
// chapter is the student's alone: it stays beside the work and is never part
// of the document, the export or a submission. F4-PM2-R15 (M5.14b/c): the plan
// (question, chapter purposes, glossary) is kept on the server by the versioned plan routes;
// the Nit and Pojmovnik views read the same plan.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { createTocStore, EMPTY_TOC, goToHeading, moveChapterInEditor, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";
import { Button, Select, TextArea, TextField } from "@ductura/ui";
import { useLocalSignedOut } from "@/components/editor/LocalDocument";

import {
  draftRows, dragSteps, EMPTY_PLAN, loadNotes, MAX_DEFINITION_LENGTH, MAX_NOTE_LENGTH, MAX_PLAN_ITEMS, MAX_QUESTION_LENGTH, MAX_TERM_LENGTH, countCutNotes, documentIdOfWorkPartsKey,
  aliasesFromText, mergePlan, planOverflow, samePlan, splitOldNotes, threadRows, withoutTerm, withPurpose, withQuestion, withTerm, type DraftPlan, type NoteStorage, type TermKind,
} from "./draft-model";
import { EMPTY_EXCERPTS, excerptStore } from "./chapter-summary";
import { draftHr as t } from "./messages.hr";
import styles from "./DraftPanelHost.module.css";
import { currentOwner, unsavedPlans } from "./unsaved-plans";
import { openWriteSession } from "./write-session";
import { createPlanApi, type PlanApi, type PlanSnapshot, type PlanVersions } from "./plan-api";
import { clearedAfter, isPristine, mergeVersionedPlan, reviewOf, savePlan, type PlanChoices, type PlanIntent, type PlanReview } from "./plan-sync";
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
type Flush = Save | "signedOut";
const overSave = (plan: DraftPlan): "overTerms" | "overPurposes" | null => {
  const over = planOverflow(plan);
  return over === null ? null : over === "terms" ? "overTerms" : "overPurposes";
};
const versionsOf = ({ stateVersion, lastClearedVersion }: PlanSnapshot): PlanVersions => ({ stateVersion, lastClearedVersion });
const EMPTY_DRAFT = { term: "", definition: "", kind: "term" as TermKind, aliases: "" };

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
  const excerpts = useMemo(() => excerptStore(editor), [editor]);
  const openings = useSyncExternalStore(excerpts.subscribe, excerpts.snapshot, () => EMPTY_EXCERPTS);
  const planTransport = useMemo(() => plans ?? createPlanApi(), [plans]);
  const [plan, setPlan] = useState<DraftPlan>(EMPTY_PLAN);
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [save, setSave] = useState<Save>("idle");
  const [refused, setRefused] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [draft, setDraft] = useState<{ term: string; definition: string; kind: TermKind; aliases: string }>(EMPTY_DRAFT);
  const [draftError, setDraftError] = useState(false);
  const [purposeError, setPurposeError] = useState(false);
  const [cutNotes, setCutNotes] = useState(0);
  const [leftover, setLeftover] = useState<readonly [string, string][]>([]);
  const [review, setReview] = useState<PlanReview | null>(null);
  const [choices, setChoices] = useState<PlanChoices>(new Map());
  const noteStore = storage === undefined ? browserStorage() : storage;
  const keys = toc.entries.map((e) => e.key);
  const keysRef = useRef<readonly string[]>(keys);
  keysRef.current = keys;
  const latest = useRef<DraftPlan>(EMPTY_PLAN);
  // The plan as the server last gave or took it here: what this view changed is `latest` against it.
  const base = useRef<DraftPlan>(EMPTY_PLAN);
  const comparisonBase = useRef<DraftPlan | undefined>(undefined);
  const versions = useRef<PlanVersions | undefined>(undefined);
  const legacy = useRef<true | undefined>(undefined);
  const blocked = useRef(false);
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
    comparisonBase.current = undefined;
    versions.current = undefined;
    legacy.current = undefined;
    blocked.current = false;
    setReview(null);
    setChoices(new Map());
    unsavedPlans.clear();
    setPlan(EMPTY_PLAN);
    setLeftover([]);
    setCutNotes(0);
    setDraft(EMPTY_DRAFT);
    setRefused(true);
  }, []);
  useEffect(() => { if (sessionEnded) end(); }, [sessionEnded, end]);

  const intent = useCallback((plan: DraftPlan): PlanIntent => ({ plan, base: base.current, versions: versions.current,
    legacy: legacy.current, comparisonBase: comparisonBase.current }), []);
  const showReview = useCallback((next: PlanReview | null) => {
    blocked.current = next !== null;
    setReview(next);
    setChoices(new Map());
  }, []);

  // Writes of one work are queued outside this instance and, across tabs, under one Web Lock (plan-writes.ts), so a
  // panel reopened before the last PUT ended waits for it. Server versions coordinate other browsers and devices.
  const flush = useCallback(async (): Promise<Flush | null> => {
    if (documentId === null || ended.current || blocked.current) return null;
    dirty.current = false;
    setSave("saving");
    const asked = intent(latest.current);
    const stop = stopped.current.signal;
    const result = await writes.run(documentId, async (): Promise<Flush | null> => {
      // The queue outlives this panel: the session is watched here, not by the panel, so a dialog closed before a
      // sign-out in another tab cannot let this write go on after it (write-session.ts).
      const session = openWriteSession(owner, stop);
      try {
        const live = () => !ended.current && session.alive();
        if (!live()) return null;
        const here = () => live() && shown.current === documentId;
        if (here() && blocked.current) return null;
        if (here()) setSave("saving");
        const sent = here() ? intent(latest.current) : asked;
        const answer = await savePlan(planTransport, documentId, sent, keysRef.current, session.signal, live);
        if (!live() || answer.kind === "stopped") return null;
        const newest = here() ? latest.current : unsavedPlans.get(documentId)?.plan ?? sent.plan;
        if (answer.kind === "review") {
          unsavedPlans.set(documentId, { ...sent, plan: newest }, owner);
          const currentReview = answer.reason === "fields" ? reviewOf({ ...sent, plan: newest }, answer.current) : answer;
          if (here()) showReview(currentReview);
          return currentReview === null ? "failed" : "idle";
        }
        if (answer.kind === "signedOut") return "signedOut";
        if (answer.kind !== "saved" && answer.kind !== "over") {
          unsavedPlans.set(documentId, { ...sent, plan: newest }, owner);
          return "failed";
        }

        const { current } = answer;
        const confirmed = answer.kind === "saved" ? current.plan : answer.plan;
        let next = confirmed;
        if (newest !== sent.plan) {
          const pending = { plan: newest, base: current.plan, versions: versionsOf(current), comparisonBase: sent.plan };
          if (answer.kind === "saved") {
            const rebased = mergeVersionedPlan(sent.plan, newest, confirmed);
            if (rebased.conflicts.length > 0) {
              writeMarker(noteStore, migratedKey(documentId));
              unsavedPlans.set(documentId, pending, owner);
              if (here()) {
                base.current = current.plan;
                versions.current = pending.versions;
                comparisonBase.current = sent.plan;
                legacy.current = undefined;
                dirty.current = false;
                showReview({ kind: "review", reason: "fields", current, conflicts: rebased.conflicts });
              }
              return "idle";
            }
            next = rebased.plan;
          } else {
            // An over-limit merge did not reach the server. Review newer typing against the original base.
            const delayed = { ...sent, plan: newest };
            const inspection = reviewOf(delayed, current);
            if (inspection !== null) {
              unsavedPlans.set(documentId, delayed, owner);
              if (here()) {
                dirty.current = false;
                showReview(inspection);
              }
              return "idle";
            }
            next = mergePlan(sent.plan, newest, confirmed);
          }
        }
        const pending = answer.kind === "over" || overSave(next) !== null || !samePlan(next, current.plan);
        if (answer.kind === "saved") writeMarker(noteStore, migratedKey(documentId));
        if (here()) {
          base.current = current.plan;
          versions.current = versionsOf(current);
          comparisonBase.current = undefined;
          legacy.current = undefined;
          latest.current = next;
          dirty.current = pending;
          setPlan(next);
        }
        if (pending) unsavedPlans.set(documentId, { plan: next, base: current.plan, versions: versionsOf(current) }, owner);
        else unsavedPlans.delete(documentId, owner);
        if (answer.kind === "over") return answer.list === "terms" ? "overTerms" : "overPurposes";
        const limit = overSave(next);
        if (limit !== null) return limit;
        return pending ? "idle" : "saved";
      } finally {
        session.close();
      }
    }).catch(() => "failed" as const);
    if (result === "signedOut") end();
    else if (result !== null && shown.current === documentId) setSave(result);
    return result;
  }, [planTransport, documentId, noteStore, end, writes, owner, intent, showReview]);

  const commit = useCallback((next: DraftPlan, write: boolean) => {
    if (ended.current || blocked.current) return;
    latest.current = next;
    setPlan(next);
    // Kept at every change (this tab's sessionStorage), so a reload or a closed dialog before the write loses nothing.
    if (documentId !== null) unsavedPlans.set(documentId, intent(next), owner);
    if (write) void flush();
    else dirty.current = true;
  }, [flush, documentId, owner, intent]);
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
    dirty.current = false;
    showReview(null);
    setSave("idle");
    setLoad("loading");
    void writes.settled(documentId).then(async () => {
      if (!active || ended.current) return null;
      const session = openWriteSession(owner, stopped.current.signal);
      try {
        if (!session.alive()) return null;
        const answer = await planTransport.read(documentId, session.signal);
        return session.alive() ? answer : null;
      } finally {
        session.close();
      }
    }).then((answer) => {
      if (answer === null || !active || ended.current) return;
      if (answer.kind !== "ready") {
        if (answer.kind === "signedOut") end();
        setLoad(answer.kind);
        return;
      }
      // Notes kept in this browser before the plan lived on the server.
      const first = loadNotes(noteStore, legacyKey ?? documentId);
      const local = Object.keys(first).length > 0 || legacyKey === undefined ? first : loadNotes(noteStore, documentId);
      const kept = unsavedPlans.get(documentId);
      let next = answer.plan;
      base.current = answer.plan;
      versions.current = versionsOf(answer);
      comparisonBase.current = undefined;
      legacy.current = undefined;
      if (kept) {
        const alreadySaved = kept.versions !== undefined && !clearedAfter(kept, answer)
          && overSave(kept.plan) === null && samePlan(kept.plan, answer.plan);
        const inspection = alreadySaved ? null : reviewOf(kept, answer);
        if (alreadySaved) unsavedPlans.delete(documentId, owner);
        else if (inspection === null) {
          next = mergeVersionedPlan(kept.comparisonBase ?? kept.base, kept.plan, answer.plan).plan;
          // A persisted retry can recognize a previous write whose response did not arrive.
          if (overSave(next) === null && samePlan(next, answer.plan)) unsavedPlans.delete(documentId, owner);
          else {
            legacy.current = kept.legacy;
            unsavedPlans.set(documentId, intent(next), owner);
            setSave(overSave(next) ?? "failed");
          }
        } else {
          next = kept.plan;
          base.current = kept.base;
          versions.current = kept.versions;
          comparisonBase.current = kept.comparisonBase;
          legacy.current = kept.legacy;
          showReview(inspection);
        }
      }
      // They move over once, into an empty plan, and a marker is kept once the server holds a plan written here.
      const marker = migratedKey(documentId);
      const done = readMarker(noteStore, marker);
      const empty = next.question === null && next.terms.length === 0 && Object.keys(next.purposes).length === 0;
      const oldNotes = splitOldNotes(local, keysRef.current);
      const moved = !kept && !done && empty && isPristine(answer) && Object.keys(oldNotes.moved).length > 0;
      if (moved) {
        next = { ...next, purposes: oldNotes.moved };
        legacy.current = true;
        setCutNotes(Math.max(countCutNotes(noteStore, legacyKey ?? documentId), countCutNotes(noteStore, documentId)));
      }
      // Beyond the server's 200, old notes not in the plan are listed (never dropped silently) on every opening.
      setLeftover(Object.keys(local).length > MAX_PLAN_ITEMS ? Object.entries(local).filter(([k]) => !(k in next.purposes)) : []);
      latest.current = next;
      setPlan(next);
      setLoad("ready");
      if (moved) commit(next, true);
      else if (!done && !kept) writeMarker(noteStore, marker);
    }).catch(() => { if (active) setLoad("unavailable"); });
    return () => { active = false; };
  }, [planTransport, documentId, legacyKey, noteStore, attempt, sessionEnded, end, commit, writes, showReview, intent, owner]);

  const settleReview = (next: DraftPlan, current: PlanSnapshot) => {
    if (documentId === null || ended.current) return;
    base.current = current.plan;
    versions.current = versionsOf(current);
    comparisonBase.current = undefined;
    legacy.current = undefined;
    latest.current = next;
    dirty.current = false;
    setPlan(next);
    showReview(null);
    if (overSave(next) === null && samePlan(next, current.plan)) {
      unsavedPlans.delete(documentId, owner);
      setSave("idle");
    } else commit(next, true);
  };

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
    const next = withTerm(plan, { term: draft.term, definition: draft.definition, kind: draft.kind, aliases: aliasesFromText(draft.aliases) });
    if (next === plan) { setDraftError(true); return; }
    if (plan.terms.length >= MAX_PLAN_ITEMS && next.terms.length > plan.terms.length) { setDraftError(true); return; }
    setDraftError(false);
    setDraft({ term: "", definition: "", kind: draft.kind, aliases: "" });
    commit(next, true);
  };

  return (
    <section data-draft-panel="" aria-label={t.label}>
      {rows.length === 0 ? <p>{t.empty}</p> : <p className={styles.note}>{t.dragHint}{ready ? ` ${t.noteHint}` : null}</p>}
      <ol className={styles.chapters}>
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
            <div className={styles.head}>
              <button type="button" className={styles.title} onClick={() => { if (editor) goToHeading(editor, row.key); }}>
                {row.number}. {row.title === "" ? t.untitled : row.title}
              </button>
              {editable ? (
                <span role="group" aria-label={t.drag} className={styles.moves}>
                  <Button tone="quiet" title={t.moveUp} aria-label={t.moveUp} disabled={i === 0} aria-keyshortcuts="Alt+Shift+ArrowUp" onClick={() => move(row.key, "up")}>
                    ↑
                  </Button>
                  <Button tone="quiet" title={t.moveDown} aria-label={t.moveDown} disabled={i === rows.length - 1} aria-keyshortcuts="Alt+Shift+ArrowDown" onClick={() => move(row.key, "down")}>
                    ↓
                  </Button>
                </span>
              ) : null}
            </div>
            <p data-chapter-excerpt="" className={styles.excerpt}>
              {openings[i] ? <><strong className={styles.spoken}>{t.excerpt}</strong> <bdi>{openings[i]}</bdi></> : t.noExcerpt}
            </p>
            {ready ? <TextArea
              label={t.noteLabel}
              rows={1}
              className={styles.purpose}
              placeholder={t.notePlaceholder}
              maxLength={MAX_NOTE_LENGTH}
              value={plan.purposes[row.key] ?? ""}
              disabled={review !== null}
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
          disabled={review !== null}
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
                {x.aliases?.length ? <> <small data-term-aliases="">{t.aliasesShown(x.aliases.join(", "))}</small></> : null}
                <Button tone="quiet" disabled={review !== null} aria-label={`${t.removeTerm}: ${x.term}`} onClick={() => commit(withoutTerm(plan, x.kind, x.term), true)}>{t.removeTerm}</Button>
              </li>
            ))}
          </ul>
        )}
        <TextField label={t.termLabel} maxLength={MAX_TERM_LENGTH} value={draft.term} onChange={(e) => setDraft({ ...draft, term: e.target.value })} />
        <TextArea label={t.definitionLabel} maxLength={MAX_DEFINITION_LENGTH} value={draft.definition} onChange={(e) => setDraft({ ...draft, definition: e.target.value })} />
        <TextField label={t.aliasesLabel} value={draft.aliases} onChange={(e) => setDraft({ ...draft, aliases: e.target.value })} />
        <Select label={t.kindLabel} value={draft.kind} options={[{ value: "term", label: t.kindTerm }, { value: "abbreviation", label: t.kindAbbreviation }]}
          onChange={(e) => setDraft({ ...draft, kind: e.target.value === "abbreviation" ? "abbreviation" : "term" })} />
        {draftError && <p role="alert">{plan.terms.length >= MAX_PLAN_ITEMS ? t.termLimit : t.termIncomplete}</p>}
        <Button disabled={review !== null} onClick={addTerm}>{t.addTerm}</Button>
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
                <Button tone="quiet" disabled={review !== null} aria-label={`${t.leftoverMove}: ${text}`} onClick={() => {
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
      {review && (
        <section aria-label={t.reviewTitle}>
          <h3>{t.reviewTitle}</h3>
          <p role="alert">{review.reason === "fields" ? t.reviewFields : review.reason === "cleared" ? t.reviewCleared : t.reviewUnversioned}</p>
          {review.reason === "fields" && <ul>
            {review.conflicts.map((item) => (
              <li key={item.id}>
                <p>{item.field === "question" ? t.questionLabel : item.field === "purpose"
                  ? rows.find((row) => row.key === item.key)?.title || t.noteLabel : t.glossaryHeading}</p>
                <Button tone="quiet" aria-pressed={choices.get(item.id) === "mine"}
                  onClick={() => setChoices((old) => new Map(old).set(item.id, "mine"))}>{t.keepMine}: {item.mine ?? t.removed}</Button>
                <Button tone="quiet" aria-pressed={choices.get(item.id) === "saved"}
                  onClick={() => setChoices((old) => new Map(old).set(item.id, "saved"))}>{t.keepSaved}: {item.saved ?? t.removed}</Button>
              </li>
            ))}
          </ul>}
          {review.reason === "fields" && <Button disabled={choices.size !== review.conflicts.length}
            onClick={() => settleReview(mergeVersionedPlan(comparisonBase.current ?? base.current, latest.current, review.current.plan, choices).plan, review.current)}>{t.saveChoices}</Button>}
          {review.reason === "cleared" && <Button onClick={() => settleReview(mergePlan(comparisonBase.current ?? base.current, latest.current, review.current.plan), review.current)}>{t.applyLocal}</Button>}
          <Button tone="quiet" onClick={() => settleReview(review.current.plan, review.current)}>{t.useSaved}</Button>
        </section>
      )}
      {!review && (save === "failed" || save === "overTerms" || save === "overPurposes") && (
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
