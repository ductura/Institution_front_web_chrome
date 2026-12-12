"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Dialog, SearchField, Select, TaskCard, TaskCardList, TextArea, TextField } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { goToSignIn } from "../../../../../../src/client/api";
import { useHost } from "../../context";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import {
  BANK_KINDS, BANK_LABEL_MAX, normalizeBankInput, removeBankEntry, removeMessage, saveBankEntry, saveEntryMessage, searchBank,
  updateBankEntry, updateMessage,
  type BankEntry, type BankInput, type BankKind, type CommentBankPort,
} from "../comment-bank/model";
import { commentBankMessages as kinds } from "../comment-bank/messages.hr";
import row from "../comment-bank/bank.module.css";
import { bankPageMessages as text } from "./messages.hr";
import { BANK_MAX, BANK_PATH, bankHasRoom, withEntry, withoutEntry } from "./model";

type Load = { kind: "ready"; entries: readonly BankEntry[] } | { kind: "unavailable" };

const unavailablePort: CommentBankPort = {
  read: async () => ({ kind: "unavailable" }),
  remove: async () => ({ kind: "unknown" }), save: async () => ({ kind: "unknown" }), update: async () => ({ kind: "unknown" }),
};

/** One entry's form (new or edited): sends nothing the server would refuse and says why. */
function EntryForm({ initial, busy, onSubmit, onCancel }: {
  initial: BankEntry | null; busy: boolean; onSubmit: (input: BankInput) => void; onCancel: () => void;
}) {
  const [body, setBody] = useState(initial?.body ?? "");
  const [kind, setKind] = useState<BankKind>(initial?.kind ?? "sugg");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [error, setError] = useState<string | undefined>();
  const submit = () => {
    const checked = normalizeBankInput(body, kind, label);
    if (!checked.ok) return setError(kinds.inputErrors[checked.error]);
    setError(undefined);
    onSubmit(checked.input);
  };
  return (
    <div role="group" aria-label={initial ? text.edit : text.add} data-testid="banka-obrazac">
      <TextArea rows={3} label={text.entryText} value={body} busy={busy} error={error} onChange={(e) => setBody(e.target.value)} />
      <Select label={text.entryKind} value={kind} busy={busy} options={BANK_KINDS.map((value) => ({ value, label: kinds.kinds[value] }))}
        onChange={(e) => setKind(e.target.value as BankKind)} />
      <TextField label={text.entryLabel} hint={text.entryLabelHint} value={label} busy={busy} maxLength={BANK_LABEL_MAX * 2}
        onChange={(e) => setLabel(e.target.value)} />
      <div className="acts">
        <Button busy={busy} onClick={submit}>{text.saveEntry}</Button>
        <Button tone="secondary" busy={busy} onClick={onCancel}>{text.cancel}</Button>
      </div>
    </div>
  );
}

/**
 * "Banka komentara" (FUN-BANKA-WEB-STRANICA): the teacher's own bank on a page of its own, without opening a work.
 * Search and kind filter, add, edit, remove after a confirmation, and "n od 200". The list changes only after the
 * server confirmed; a failed read is "unavailable" with a button, never an empty bank; an entry that is no longer
 * there (404) is said and the list is read again.
 */
export default function BankPage({ port = unavailablePort, leave }: { port?: CommentBankPort; leave?: (href: string) => void }) {
  const { base } = useHost();
  const [read, setRead] = useState<Load | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<BankKind | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [confirming, setConfirming] = useState<BankEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const working = useRef(false);

  useEffect(() => {
    let live = true;
    setRead(null);
    port.read().then((next) => { if (live) setRead(next); }).catch(() => { if (live) setRead({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [port, attempt]);

  const setEntries = (change: (current: readonly BankEntry[]) => readonly BankEntry[]) =>
    setRead((current) => (current?.kind === "ready" ? { kind: "ready", entries: change(current.entries) } : current));
  const toSignIn = () => goToSignIn(appHref(base, BANK_PATH), leave);

  /** One write at a time; a second click before the buttons re-render sends nothing. */
  const run = async (work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try { await work(); } finally { working.current = false; setBusy(false); }
  };
  const said = (message: string, ok: boolean) => setNote({ text: message, ok });
  const add = (input: BankInput) => run(async () => {
    const result = await saveBankEntry(port, input);
    said(saveEntryMessage(result), result.kind === "saved");
    if (result.kind === "saved") { setEntries((c) => withEntry(c, result.entry)); setEditing(null); }
    if (result.kind === "signedOut") toSignIn();
  });
  const change = (id: string, input: BankInput) => run(async () => {
    const result = await updateBankEntry(port, id, input);
    said(updateMessage(result), result.kind === "updated");
    if (result.kind === "updated") { setEntries((c) => withEntry(c, result.entry)); setEditing(null); }
    if (result.kind === "gone") { setEntries((c) => withoutEntry(c, id)); setEditing(null); }
    if (result.kind === "signedOut") toSignIn();
  });
  const remove = (entry: BankEntry) => run(async () => {
    const result = await removeBankEntry(port, entry.id);
    setConfirming(null);
    if (result.kind === "removed") { said(removeMessage(result), true); setEntries((c) => withoutEntry(c, entry.id)); return; }
    if (result.kind === "signedOut") { said(text.signedOut, false); toSignIn(); return; }
    // A refusal can mean the entry is gone (404 is not told apart by the port): read again and say so when it is.
    if (result.kind === "rejected") {
      const next = await port.read().catch((): Load => ({ kind: "unavailable" }));
      if (next.kind === "ready" && !next.entries.some((e) => e.id === entry.id)) { setRead(next); said(text.stale, false); return; }
    }
    said(removeMessage(result), false);
  });

  const teacherRead: TeacherRead<readonly BankEntry[]> | null = read === null ? null
    : read.kind === "ready" ? { kind: "ready", value: read.entries } : { kind: "unavailable" };
  const back = <a className="btn secondary" href={appHref(base, "/nastavnik/moji-kolegiji")}>{text.backToCourses}</a>;

  return (
    <>
    <TeacherPage title={text.title} lead={text.lead} loading={text.loading} read={teacherRead} retry={() => setAttempt((n) => n + 1)}
      unavailable={text.unavailable} retryLabel={text.retry} actions={() => back}
      ready={(all) => {
        const shown = searchBank(all, query, kindFilter);
        return (
          <section className="card" aria-label={text.title} data-testid="banka-stranica">
            <p className="note" data-testid="banka-broj">{text.countLabel}: {text.count(all.length, BANK_MAX)}</p>
            <SearchField fill label={text.search} value={query} onChange={setQuery} />
            <Select label={text.kindFilter} value={kindFilter ?? ""} placeholder={text.allKinds}
              options={BANK_KINDS.map((value) => ({ value, label: kinds.kinds[value] }))}
              onChange={(e) => setKindFilter(e.target.value === "" ? null : (e.target.value as BankKind))} />
            {all.length === 0 ? <p className="note" data-testid="banka-prazno">{text.empty}</p>
              : shown.length === 0 ? <p className="note" data-testid="banka-nema">{text.noMatch}</p> : (
                <TaskCardList label={text.title}>
                  {shown.map((entry) => editing === entry.id ? (
                    <li key={entry.id} className={`item ${row.row}`} data-testid="banka-unos">
                      <EntryForm initial={entry} busy={busy} onSubmit={(input) => void change(entry.id, input)} onCancel={() => setEditing(null)} />
                    </li>
                  ) : (
                    // Each kind in its own hue, as each course on the student's cards; the text is the title.
                    <TaskCard key={entry.id} as="li" slot={BANK_KINDS.indexOf(entry.kind)} marks={{ "data-testid": "banka-unos" }}
                      title={<span data-testid="banka-tekst">{entry.body}</span>} meta={text.kindLine(entry.title, entry.label)}
                      action={(
                        <>
                          <Button tone="secondary" size="small" busy={busy} onClick={() => setEditing(entry.id)}>{text.edit}</Button>
                          <Button tone="secondary" size="small" busy={busy} onClick={() => setConfirming(entry)}>{text.remove}</Button>
                        </>
                      )} />
                  ))}
                </TaskCardList>
              )}
            {editing === "new" ? <EntryForm initial={null} busy={busy} onSubmit={(input) => void add(input)} onCancel={() => setEditing(null)} />
              : bankHasRoom(all) ? <Button busy={busy} onClick={() => setEditing("new")}>{text.add}</Button>
                : <p className="note" role="status" data-testid="banka-puna">{text.limitReached}</p>}
            {note !== null && (note.ok
              ? <p className="note" role="status" aria-live="polite" data-testid="banka-poruka">{note.text}</p>
              : <p className="note" role="alert" data-testid="banka-poruka">{note.text}</p>)}
          </section>
        );
      }}
    />
    <Dialog open={confirming !== null} title={text.confirmTitle} dismissible={!busy} onClose={() => setConfirming(null)}
      actions={<>
        <Button busy={busy} onClick={() => { if (confirming !== null) void remove(confirming); }}>{text.confirmRemove}</Button>
        <Button tone="secondary" busy={busy} onClick={() => setConfirming(null)}>{text.cancel}</Button>
      </>}>
      <p>{text.confirmBody}</p>
    </Dialog>
    </>
  );
}
