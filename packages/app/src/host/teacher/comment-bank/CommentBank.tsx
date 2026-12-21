"use client";

import { CategoryField, CategoryFilter, categorySuffix } from "./Category";
import { ShareAction, shareInput, ShareMark, SharePanel, useSharing } from "./Share";
import type { BankCategory, BankCategoryFilter } from "./model";
import { useEffect, useRef, useState } from "react";
import { Button, SearchField, Select, TextArea, TextField } from "@ductura/ui";

import { LoadAlert } from "../../states/States";

import {
  BANK_KINDS, BANK_LABEL_MAX, draftMessage, draftsAfterPublish, isMine, normalizeBankInput, publishDraftGroup, publishMessage, removeBankEntry,
  removeMessage, saveBankEntry, saveDraftComment, saveEntryMessage, searchBank, updateBankEntry, updateMessage,
  type BankEntry, type BankInput, type BankKind, type CommentBankPort, type DraftAnchor, type DraftCommentsPort, type WorkComment,
} from "./model";
import { commentBankMessages as text } from "./messages.hr";
import row from "./bank.module.css";

/** Outcomes that went through; any other note is a refusal or an unknown outcome and is shown in the error frame. */
const SUCCESS: ReadonlySet<string> = new Set([text.draftSaved, text.published, text.entrySaved, text.entryUpdated, text.removed]);

/** The form of one bank entry (new or edited); it sends nothing the server would refuse and shows why. */
function EntryForm({ initial, busy, onSubmit, onCancel }: {
  initial: BankEntry | null; busy: boolean;
  onSubmit: (input: BankInput) => void; onCancel: () => void;
}) {
  const [textValue, setTextValue] = useState(initial?.body ?? "");
  const [kind, setKind] = useState<BankKind>(initial?.kind ?? "sugg");
  const [category, setCategory] = useState<BankCategory | null>(initial?.category ?? null);
  const [label, setLabel] = useState(initial?.label ?? "");
  const [error, setError] = useState<string | undefined>();
  const submit = () => {
    const checked = normalizeBankInput(textValue, kind, label, category);
    if (!checked.ok) return setError(text.inputErrors[checked.error]);
    setError(undefined);
    onSubmit(checked.input);
  };
  return (
    <div role="group" aria-label={initial ? text.edit : text.add}>
      <TextArea rows={3} label={text.entryText} value={textValue} busy={busy} error={error}
        onChange={(event) => setTextValue(event.target.value)} />
      <Select label={text.entryKind} value={kind} busy={busy}
        options={BANK_KINDS.map((value) => ({ value, label: text.kinds[value] }))}
        onChange={(event) => setKind(event.target.value as BankKind)} />
      <CategoryField value={category} onChange={setCategory} busy={busy} />
      <TextField label={text.entryLabel} hint={text.entryLabelHint} value={label} busy={busy} maxLength={BANK_LABEL_MAX * 2}
        onChange={(event) => setLabel(event.target.value)} />
      <Button disabled={busy} onClick={submit}>{text.saveEntry}</Button>{" "}
      <Button disabled={busy} onClick={onCancel}>{text.cancel}</Button>
    </div>
  );
}

/**
 * The teacher's deferred comments and comment bank on one work (WEB-1704; M6.7). Comments are
 * saved as drafts the student does not see, a comment can be picked from the searchable bank, and
 * the drafts are published as one group.
 */
export default function CommentBank(
  { assignmentId, drafts: draftsPort, bank: bankPort, anchor, onPublished, onInsert }:
  { assignmentId: string; drafts: DraftCommentsPort; bank: CommentBankPort; anchor?: DraftAnchor | null;
    onPublished?: (ids: readonly string[]) => void;
    /** Puts a bank text into the comment being written on the marked passage (needs the passage). */
    onInsert?: (text: string) => void },
) {
  const [drafts, setDrafts] = useState<readonly WorkComment[]>([]);
  const [entries, setEntries] = useState<readonly BankEntry[] | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<BankCategoryFilter>(null);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<BankKind | null>(null);
  // The id of the entry being edited, "new" for a new one, null for none.
  const [editing, setEditing] = useState<string | "new" | null>(null);
  // The id of the entry whose course is being chosen.
  const [choosing, setChoosing] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // The bank is "loading" until the first answer; a failed read is not an empty bank.
  const [bankFailed, setBankFailed] = useState(false);
  // Set synchronously, so a second click before the button re-renders as disabled sends nothing.
  const publishing = useRef(false);

  useEffect(() => {
    let active = true;
    void draftsPort.listDrafts(assignmentId)
      .then((read) => { if (active && read.kind === "ready") setDrafts(read.drafts); })
      .catch(() => undefined);
    void bankPort.read()
      .then((read) => { if (!active) return; setEntries(read.kind === "ready" ? read.entries : null); setBankFailed(read.kind !== "ready"); })
      .catch(() => { if (active) { setEntries(null); setBankFailed(true); } });
    return () => { active = false; };
  }, [assignmentId, draftsPort, bankPort, attempt]);

  const save = async () => {
    setBusy(true);
    const result = await saveDraftComment(draftsPort, assignmentId, body, anchor ?? undefined);
    setBusy(false);
    setNote(draftMessage(result));
    if (result.kind === "saved") { setDrafts((current) => [...current, result.draft]); setBody(""); }
  };

  const remove = async (entryId: string) => {
    setBusy(true);
    const result = await removeBankEntry(bankPort, entryId);
    setBusy(false);
    setNote(removeMessage(result));
    // The entry leaves the list only after the server confirmed it.
    if (result.kind === "removed") setEntries((current) => (current === null ? current : current.filter((entry) => entry.id !== entryId)));
  };

  const saveEntry = async (input: BankInput) => {
    setBusy(true);
    const result = await saveBankEntry(bankPort, input);
    setBusy(false);
    setNote(saveEntryMessage(result));
    if (result.kind === "saved") { setEntries((current) => [...(current ?? []), result.entry]); setEditing(null); }
  };

  /** Closes what is open in this row only, so a text being written elsewhere stays. */
  const close = (entryId: string) => {
    setEditing((current) => (current === entryId ? null : current));
    setChoosing((current) => (current === entryId ? null : current));
  };

  const changeEntry = async (entryId: string, input: BankInput) => {
    setBusy(true);
    const result = await updateBankEntry(bankPort, entryId, input);
    setBusy(false);
    setNote(updateMessage(result));
    // The entry changes only after the server confirmed it; a 404 drops it, as it is not the teacher's.
    if (result.kind === "updated") {
      setEntries((current) => (current === null ? current : current.map((entry) => (entry.id === entryId ? { ...entry, ...result.entry } : entry))));
      close(entryId);
    }
    if (result.kind === "gone") {
      setEntries((current) => (current === null ? current : current.filter((entry) => entry.id !== entryId)));
      close(entryId);
    }
  };

  const publish = async () => {
    if (publishing.current) return;
    publishing.current = true;
    setBusy(true);
    try {
      const result = await publishDraftGroup(draftsPort, assignmentId, drafts.map((draft) => draft.id));
      setNote(publishMessage(result));
      // On a 409 the list is read again before the button opens, so it never sends the stale list.
      const next = await draftsAfterPublish(draftsPort, assignmentId, result);
      if (next !== null) setDrafts(next);
      if (result.kind === "published") onPublished?.(result.ids);
    } finally {
      publishing.current = false;
      setBusy(false);
    }
  };

  const sharing = useSharing(bankPort, entries);
  const shown = entries === null ? [] : searchBank(entries, query, kindFilter, categoryFilter);

  return (
    <section className={row.surface} aria-label={text.title}>
      <h2>{text.title}</h2>
      <h3>{text.bankTitle}</h3>
      {entries === null ? (
        bankFailed
          ? <LoadAlert body={text.bankUnavailable} retry={{ label: text.retry, onRetry: () => { setBankFailed(false); setAttempt((n) => n + 1); } }} />
          : <p role="status">{text.bankLoading}</p>
      ) : (
        <>
          <SearchField fill label={text.search} value={query} onChange={setQuery} />
          <Select label={text.kindFilter} value={kindFilter ?? ""} placeholder={text.allKinds}
            options={BANK_KINDS.map((value) => ({ value, label: text.kinds[value] }))}
            onChange={(event) => setKindFilter(event.target.value === "" ? null : (event.target.value as BankKind))} />
          <CategoryFilter value={categoryFilter} onChange={setCategoryFilter} />
          {entries.length === 0 ? <p className="note">{text.emptyBank}</p> : shown.length === 0 ? <p className="note">{text.noMatch}</p> : (
            <ul className="list" role="list">
              {shown.map((entry) => (
                <li key={entry.id} className={`item ${row.row}`}>
                  {editing === entry.id ? (
                    <EntryForm initial={entry} busy={busy} onSubmit={(input) => void changeEntry(entry.id, input)} onCancel={() => setEditing(null)} />
                  ) : (
                    <>
                      <span className={row.text}>
                        <strong className={row.title}>{entry.title}{entry.label === null ? null : <> ({entry.label})</>}{categorySuffix(entry)}</strong>
                        <span className={row.body}>{entry.body}</span>
                        <ShareMark entry={entry} sharing={sharing} />
                      </span>
                      <span className={row.acts}>
                        {onInsert && <Button size="small" disabled={!anchor} onClick={() => onInsert(entry.body)}>{text.insert}</Button>}
                        <Button size="small" tone="secondary" onClick={() => setBody(entry.body)}>{text.pick}</Button>
                        {isMine(entry) && <>
                          <ShareAction entry={entry} sharing={sharing} open={choosing === entry.id} busy={busy}
                            onToggle={() => setChoosing((c) => (c === entry.id ? null : entry.id))} onShare={(course) => void changeEntry(entry.id, shareInput(entry, course))} />
                          <Button size="small" tone="secondary" disabled={busy} onClick={() => { setChoosing(null); setEditing(entry.id); }}>{text.edit}</Button>
                          <Button size="small" tone="danger" disabled={busy} onClick={() => void remove(entry.id)}>{text.remove}</Button>
                        </>}
                      </span>
                      {sharing !== null && choosing === entry.id && (
                        <SharePanel sharing={sharing} busy={busy} onShare={(course) => void changeEntry(entry.id, shareInput(entry, course))} onCancel={() => setChoosing(null)} />
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          {editing === "new"
            ? <EntryForm initial={null} busy={busy} onSubmit={(input) => void saveEntry(input)} onCancel={() => setEditing(null)} />
            : <Button disabled={busy} onClick={() => setEditing("new")}>{text.add}</Button>}
        </>
      )}
      <label>{text.field}<textarea value={body} onChange={(event) => setBody(event.target.value)} /></label>
      {!anchor && <p>{text.needAnchor}</p>}
      <Button disabled={busy || !anchor || body.trim() === ""} onClick={() => void save()}>{text.saveDraft}</Button>
      <h3>{text.draftsTitle}</h3>
      <p>{text.draftsNote}</p>
      {drafts.length === 0 ? <p>{text.noDrafts}</p> : (
        <ul>
          {drafts.map((draft) => <li key={draft.id} data-state="draft"><strong>{text.draftBadge}: </strong>{draft.body}</li>)}
        </ul>
      )}
      <Button disabled={busy || drafts.length === 0} onClick={() => void publish()}>{text.publish}</Button>
      {note !== null && !SUCCESS.has(note)
        ? <LoadAlert body={note} />
        : <p role="status" aria-live="polite">{note}</p>}
    </section>
  );
}
