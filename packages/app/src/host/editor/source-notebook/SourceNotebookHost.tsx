"use client";

import { Button, Details, SearchField, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";
import { createSourceNote, deleteSourceNote, updateSourceNote } from "@/client/source-notebook";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import type { ProofSource } from "@/components/editor/sources/proofs/proof-sources";
import { requestRevealSection } from "@/components/editor/layout-prefs/reveal-section";
import { sourceNotebookHr as t } from "./messages.hr";
import { onNoteFromProof, type NoteFromProof } from "@/components/editor/sources/proofs/note-from-proof";
import { citationFromNote, findNotes, insertNotebookCitation, loadNotebook, type NotebookEntry } from "./notebook";
import { onNotesChanged } from "../pdf-reader/notes-changed";
import { noteKey, readLinks, withLink, writeLinks } from "./links";
import { NoteLinksRow } from "./NoteLinks";
import styles from "./SourceNotebook.module.css";

// Two optional observation forms about a source; both become an ordinary private note.
const CHECKS = {
  origin: { title: t.check, hint: t.checkHint, need: t.needCheck, fields: [t.author, t.publisher] },
  funding: { title: t.fundingCheck, hint: t.fundingHint, need: t.needFunding, fields: [t.funding, t.conflict] },
} as const;
type SourceCheck = { kind: keyof typeof CHECKS; values: readonly [string, string] };

// Store only the student's observations in the private note, never in a quotation or the document.
// An empty field is left out: it records nothing, in either direction.
function checkNote({ kind, values }: SourceCheck) {
  return CHECKS[kind].fields.flatMap((label, i) => values[i]!.trim() ? [`${label}: ${values[i]!.trim()}`] : []).join("\n");
}

type Form = { check?: SourceCheck; sourceId: string; noteId: string | null; draft: { quote: string; page: string; note: string } };
type Notice = "checkUnavailable" | "saved" | "removed" | "invalid" | "notFound" | "saveFailed" | "removeFailed" | null;

type Props = {
  documentId: string;
  editor: NonNullable<ReturnType<typeof useLocalEditor>>;
  sources: readonly ProofSource[];
  canInsert: boolean;
};

export function SourceNotebookHost({ supported, ...props }: Props & { supported: boolean }) {
  return <WorkNotebook key={props.documentId} supported={supported} {...props} />;
}

function WorkNotebook({ supported, ...props }: Props & { supported: boolean }) {
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState<(NoteFromProof & { n: number }) | null>(null);
  useEffect(() => onNoteFromProof((detail) => {
    // The notebook lives in the left panel's "stash" section: reveal it first, or the form would open out of sight.
    requestRevealSection("stash");
    setOpen(true);
    setSeed((prev) => ({ ...detail, n: (prev?.n ?? 0) + 1 }));
  }), []);

  return <Details summary={t.title} open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
    {open && (!supported ? <p>{t.unsupported}</p>
      : <NotebookNotes {...props} seed={seed} />)}
  </Details>;
}

function NotebookNotes({ documentId, editor, sources, canInsert, seed }: Props & { seed: (NoteFromProof & { n: number }) | null }) {
  // The editor also supplies new arrays on cursor changes. Refresh notes only for a changed list.
  const [workSources, setWorkSources] = useState(sources);
  const seenSeed = useRef<typeof seed>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [feedback, setFeedback] = useState<"inserted" | "insertionFailed" | null>(null);
  const [load, setLoad] = useState<Awaited<ReturnType<typeof loadNotebook>> | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [form, setForm] = useState<Form | null>(null);
  const [formError, setFormError] = useState<"needSource" | "needText" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [links, setLinks] = useState(() => readLinks(documentId));
  const [linkFailed, setLinkFailed] = useState(false);
  const [opened, setOpened] = useState<{ key: string } | null>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!opened) return;
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>(":scope > li") ?? []);
    const row = rows.find((li) => li.dataset.note === opened.key);
    row?.scrollIntoView?.({ block: "nearest" });
    row?.focus({ preventScroll: true });
  }, [opened]);

  if (workSources.length !== sources.length ||
    workSources.some((s, i) => s.id !== sources[i]?.id || s.label !== sources[i]?.label)) {
    setWorkSources(sources);
    setLoad(null);
    setLoadFailed(false);
    setConfirming(null);
  }
  const check = form?.check;
  const locked = Boolean(check && form?.sourceId && check.values.some(Boolean));
  const missing = Boolean(form?.sourceId && !workSources.some(s => s.id === form.sourceId));

  // C-52: a proof asked for a note; open the form with its source, page and note filled in.
  useEffect(() => {
    if (!seed || seenSeed.current === seed || !workSources.some((s) => s.id === seed.sourceId)) return;
    if (locked) return;
    seenSeed.current = seed;
    setNotice(null);
    setFormError(null);
    setForm({ sourceId: seed.sourceId, noteId: null, draft: { quote: seed.quote ?? "", page: seed.page, note: seed.note } });
  }, [seed, workSources, locked]);

  useEffect(() => {
    const controller = new AbortController();
    void loadNotebook(documentId, workSources, controller.signal).then(
      (result) => { if (!controller.signal.aborted) setLoad(result); },
      () => { if (!controller.signal.aborted) setLoadFailed(true); },
    );
    return () => controller.abort();
  }, [documentId, workSources, attempt]);

  // The PDF reader saved a note: read the list again.
  useEffect(() => onNotesChanged(() => { setLoad(null); setLoadFailed(false); setAttempt((n) => n + 1); }), []);

  const insert = (entry: NotebookEntry) => {
    const tr = !editor.isDestroyed && editor.isEditable ? insertNotebookCitation(editor.state, entry) : null;
    if (!tr) return setFeedback("insertionFailed");
    editor.view.dispatch(tr);
    setFeedback("inserted");
    editor.commands.focus();
  };

  const reload = () => { setLoad(null); setLoadFailed(false); setAttempt((n) => n + 1); };
  const outcome = (kind: string, failed: "saveFailed" | "removeFailed") => {
    if (kind === "notFound" && check && failed === "saveFailed") {
      setNotice("checkUnavailable");
      reload();
      return;
    }
    if (kind === "signedOut") return reload(); // the next read answers signedOut and shows its message
    setNotice(kind === "invalid" ? "invalid" : kind === "notFound" ? "notFound" : failed);
    if (kind === "notFound") { if (!check) setForm(null); setConfirming(null); reload(); }
  };
  const startNote = (check?: SourceCheck) => {
    setNotice(null);
    setFormError(null);
    setForm({
      sourceId: workSources.length === 1 ? workSources[0]!.id : "",
      noteId: null, draft: { quote: "", page: "", note: "" },
      ...(check && { check }),
    });
  };
  const submit = async () => {
    if (!form || busy || missing) return;
    const draft = form.check ? { quote: "", page: "", note: checkNote(form.check) } : form.draft;
    const { quote, page, note } = draft;
    if (!form.sourceId) return setFormError("needSource");
    if (!quote.trim() && !page.trim() && !note.trim()) return setFormError("needText");
    setFormError(null);
    setBusy(true);
    const result = form.noteId
      ? await updateSourceNote(documentId, form.sourceId, form.noteId, form.draft)
      : await createSourceNote(documentId, form.sourceId, draft);
    setBusy(false);
    if (result.kind !== "ok") return outcome(result.kind, "saveFailed");
    setForm(null);
    setNotice("saved");
    reload();
  };
  const remove = async (entry: NotebookEntry) => {
    if (busy) return;
    if (confirming !== `${entry.source.id}:${entry.id}`) return setConfirming(`${entry.source.id}:${entry.id}`);
    setBusy(true);
    const result = await deleteSourceNote(documentId, entry.source.id, entry.id);
    setBusy(false);
    setConfirming(null);
    if (result.kind !== "ok") return outcome(result.kind, "removeFailed");
    setNotice("removed");
    reload();
  };
  const link = (from: string, to: string, on: boolean) => {
    const next = withLink(links, from, to, on);
    setLinks(next);
    setLinkFailed(!writeLinks(documentId, next));
  };
  // The linked note may be filtered out by the search, so the search is cleared before the jump.
  const openNote = (key: string) => { setQuery(""); setOpened({ key }); };
  const field = (key: keyof Form["draft"], value: string) => {
    if (form) { setForm({ ...form, draft: { ...form.draft, [key]: value } }); setFormError(null); }
  };

  if (load?.kind === "signedOut") return <p role="status">{t.signedOut}</p>;
  if (!workSources.length && !form) return <p>{t.noSources}</p>;
  const entries = load?.entries ?? [];
  const results = findNotes(entries, query);
  const error = loadFailed || load?.incomplete;

  return <div className={styles.content}>
    {error && <div>
      <p role="alert">{entries.length > 0 ? t.partial : t.unavailable}</p>
      <Button tone="quiet" onClick={() => { setLoad(null); setLoadFailed(false); setAttempt(attempt + 1); }}>
        {t.retry}
      </Button>
    </div>}
    {form
      ? <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {missing && <p role="alert">{t.checkUnavailable}</p>}
        {form.noteId === null && !missing && <Select disabled={locked} hint={locked ? t.checkLocked : undefined} label={t.formSource} busy={busy} placeholder={t.formSourcePlaceholder} value={form.sourceId}
          options={workSources.map((s) => ({ value: s.id, label: s.label }))}
          error={formError === "needSource" ? t.needSource : undefined}
          onChange={(event) => {
            if (locked) return;
            setForm({ ...form, sourceId: event.currentTarget.value });
            setFormError(null);
          }} />}
        {check ? <>
          <strong>{CHECKS[check.kind].title}</strong>
          <p>{CHECKS[check.kind].hint}</p>
          {CHECKS[check.kind].fields.map((label, i) => <TextArea key={label} label={label} disabled={!form.sourceId}
            busy={busy} maxLength={1900} value={check.values[i]!}
            error={i === 0 && formError === "needText" ? CHECKS[check.kind].need : undefined}
            onChange={(e) => {
              const values: [string, string] = [...check.values];
              values[i] = e.currentTarget.value;
              setForm({ ...form, check: { kind: check.kind, values } });
              setFormError(null);
            }} />)}
        </> : <>
          <TextArea label={t.formQuote} placeholder={t.formQuoteHint} busy={busy} value={form.draft.quote} maxLength={4000} onChange={(e) => field("quote", e.currentTarget.value)} />
          <TextField label={t.formPage} busy={busy} value={form.draft.page} maxLength={80} onChange={(e) => field("page", e.currentTarget.value)} />
          <TextArea label={t.formNote} busy={busy} value={form.draft.note} maxLength={4000}
            error={formError === "needText" ? t.needText : undefined} onChange={(e) => field("note", e.currentTarget.value)} />
        </>}
        <Button type="submit" disabled={busy || missing}>{t.save}</Button>
        <Button type="button" tone="quiet" disabled={busy} onClick={() => { setForm(null); setFormError(null); setNotice(null); }}>{t.cancel}</Button>
      </form>
      : <>
        <Button tone="quiet" disabled={busy} onClick={() => startNote()}>{t.add}</Button>
        {(["origin", "funding"] as const).map((kind) => <Button key={kind} tone="quiet" disabled={busy}
          onClick={() => startNote({ kind, values: ["", ""] })}>{CHECKS[kind].title}</Button>)}
      </>}
    {entries.length > 0 && <>
      <SearchField fill label={t.search} value={query}
        onChange={(next) => { setQuery(next); setFeedback(null); }} />
      {!canInsert && editor.isEditable && <p>{t.selectText}</p>}
      <ul ref={list} className={styles.notes}>
        {results.map((entry) => {
          const citation = citationFromNote(entry);
          return <li className={styles.note} key={`${entry.source.id}:${entry.id}`} data-note={noteKey(entry)} tabIndex={-1}>
            <strong>{entry.source.label}{entry.page && `, ${t.page(entry.page)}`}</strong>
            {entry.quote && <blockquote>{entry.quote}</blockquote>}
            {entry.note && <p>{entry.note}</p>}
            {citation.kind === "ready"
              ? <Button tone="quiet" disabled={!canInsert}
                  onClick={() => insert(entry)}>
                  {citation.text ? t.insertQuote : t.insertReference}
                </Button>
              : <small>{t[citation.kind]}</small>}
            <Button tone="quiet" disabled={busy || locked} onClick={() => {
              setNotice(null); setConfirming(null);
              setForm({ sourceId: entry.source.id, noteId: entry.id,
                draft: { quote: entry.quote ?? "", page: entry.page ?? "", note: entry.note ?? "" } });
            }}>{t.edit}</Button>
            <Button tone="quiet" disabled={busy} onClick={() => void remove(entry)}>
              {confirming === `${entry.source.id}:${entry.id}` ? t.confirmRemove : t.remove}
            </Button>
            <NoteLinksRow entry={entry} entries={entries} links={links} onChange={link} onOpen={openNote} />
          </li>;
        })}
      </ul>
    </>}
    <p role="status">
      {feedback === "inserted" ? t.inserted
        : !load && !error ? t.loading
        : load && !error && !entries.length ? t.empty
        : entries.length > 0 && !results.length ? t.noMatches : null}
    </p>
    {notice && !(missing && notice === "checkUnavailable") && <p role={notice === "saved" || notice === "removed" ? "status" : "alert"}>{t[notice]}</p>}
    {linkFailed && <p role="alert">{t.linksFailed}</p>}
    {feedback === "insertionFailed" && <p role="alert">{t.insertionFailed}</p>}
  </div>;
}
