"use client";

import bank from "../comment-bank/bank.module.css";
import { CategoryField, CategoryFilter, categorySuffix } from "../comment-bank/Category";
import { ShareAction, shareInput, shareLine, SharePanel, useSharing } from "../comment-bank/Share";
import type { BankCategory, BankCategoryFilter } from "../comment-bank/model";
import { useEffect, useRef, useState } from "react";
import {
  Button, CalmFilters, CalmRow, CalmRows, Dialog, SearchField, Select, TextArea, TextField,
} from "@ductura/ui";

import { appHref } from "../../../../../../src/components/shell/nav";
import { goToSignIn } from "../../../../../../src/client/api";
import { useHost } from "../../context";
import { RowAction } from "../../institution/RowAction";
import { RowMore } from "../../shared/RowMore";
import { TeacherPage, type TeacherRead } from "../shell/TeacherPage";
import {
  BANK_KINDS, BANK_LABEL_MAX, entryStart, isMine, normalizeBankInput, removeBankEntry, removeMessage, saveBankEntry, saveEntryMessage, searchBank,
  updateBankEntry, updateMessage,
  type BankEntry, type BankInput, type BankKind, type CommentBankPort,
} from "../comment-bank/model";
import { commentBankMessages as kinds } from "../comment-bank/messages.hr";
import styles from "./bank-page.module.css";
import { bankPageMessages as text } from "./messages.hr";
import { BANK_MAX, BANK_PATH, bankHasRoom, withEntry, withoutEntry } from "./model";

type Load = { kind: "ready"; entries: readonly BankEntry[] } | { kind: "unavailable" };

const unavailablePort: CommentBankPort = {
  read: async () => ({ kind: "unavailable" }),
  remove: async () => ({ kind: "unknown" }), save: async () => ({ kind: "unknown" }), update: async () => ({ kind: "unknown" }),
};

/** Where the reader is put once the page has settled after an action: a row's part, or the page's title when no row is left. */
type Goal = { to: "share" | "text" | "choice"; id: string } | { to: "title" };
const GOALS = { share: "[data-share]", text: "[data-entry-text]", choice: "select" } as const;

/** The sharing line continues the row's meta after a comma, so it starts in lower case. */
const shareSuffix = (line: string | null) => (line === null ? "" : `, ${line.charAt(0).toLowerCase()}${line.slice(1)}`);

/** One entry's form (new or edited): sends nothing the server would refuse and says why. */
function EntryForm({ initial, busy, onSubmit, onCancel }: {
  initial: BankEntry | null; busy: boolean; onSubmit: (input: BankInput) => void; onCancel: () => void;
}) {
  const [body, setBody] = useState(initial?.body ?? "");
  const [kind, setKind] = useState<BankKind>(initial?.kind ?? "sugg");
  const [category, setCategory] = useState<BankCategory | null>(initial?.category ?? null);
  const [label, setLabel] = useState(initial?.label ?? "");
  const [error, setError] = useState<string | undefined>();
  const form = useRef<HTMLDivElement>(null);
  // The button or menu that opened the form is gone by now, so the writing starts in its first field.
  useEffect(() => { form.current?.querySelector("textarea")?.focus(); }, []);
  const submit = () => {
    const checked = normalizeBankInput(body, kind, label, category);
    if (!checked.ok) return setError(kinds.inputErrors[checked.error]);
    setError(undefined);
    onSubmit(checked.input);
  };
  return (
    <div ref={form} className={styles.form} role="group" aria-label={initial ? text.edit : text.add} data-testid="banka-obrazac">
      <TextArea rows={3} label={text.entryText} value={body} busy={busy} error={error} onChange={(e) => setBody(e.target.value)} />
      <Select label={text.entryKind} value={kind} busy={busy} options={BANK_KINDS.map((value) => ({ value, label: kinds.kinds[value] }))}
        onChange={(e) => setKind(e.target.value as BankKind)} />
      <CategoryField value={category} onChange={setCategory} busy={busy} />
      <TextField label={text.entryLabel} hint={text.entryLabelHint} value={label} busy={busy} maxLength={BANK_LABEL_MAX * 2}
        onChange={(e) => setLabel(e.target.value)} />
      <div className="acts">
        <Button busy={busy} onClick={submit}>{text.saveEntry}</Button>
        <RowAction disabled={busy} onClick={onCancel}>{text.cancel}</RowAction>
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
  const [categoryFilter, setCategoryFilter] = useState<BankCategoryFilter>(null);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<BankKind | null>(null);
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [choosing, setChoosing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<BankEntry | null>(null);
  const [busy, setBusy] = useState(false);
  /** What the last write did; it goes as soon as the next form or action starts. `at` is the entry in whose row it is said. */
  const [note, setNote] = useState<{ text: string; ok: boolean; at: string | null } | null>(null);
  /** The course the server refused in the open choice; said there, not in the note. */
  const [refused, setRefused] = useState<string | null>(null);
  const working = useRef(false);
  const page = useRef<HTMLDivElement>(null);
  const goal = useRef<Goal | null>(null);

  useEffect(() => {
    let live = true;
    setRead(null);
    port.read().then((next) => { if (live) setRead(next); }).catch(() => { if (live) setRead({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [port, attempt]);

  const sharing = useSharing(port, read?.kind === "ready" ? read.entries : null, choosing);
  const rowsOnPage = () => [...(page.current?.querySelectorAll<HTMLElement>("[data-entry]") ?? [])];
  // The button that was pressed is disabled or gone by now, so the focus is put back once nothing runs any more.
  useEffect(() => {
    const next = goal.current;
    if (next === null || busy) return;
    goal.current = null;
    const row = next.to === "title" ? undefined : rowsOnPage().find((r) => r.dataset.entry === next.id);
    const now = document.activeElement;
    if (now !== null && now !== document.body && !row?.contains(now)) return; // the reader has moved on
    const target = next.to === "title" ? null : row?.querySelector<HTMLElement>(GOALS[next.to]);
    if (target) return target.focus();
    const title = page.current?.querySelector("h1");
    title?.setAttribute("tabindex", "-1");
    title?.focus();
  });
  // What is said about a row stands under its form, so in the last rows it would stay below the edge of the window.
  // Runs after the focus is put back, and not when the reader has gone on to something else.
  useEffect(() => {
    if (busy || note === null || note.at === null) return;
    const row = rowsOnPage().find((r) => r.dataset.entry === note.at);
    const now = document.activeElement;
    if (now !== null && now !== document.body && !row?.contains(now)) return;
    row?.querySelector('[data-testid="banka-poruka"]')?.scrollIntoView?.({ block: "nearest" });
  }, [note, busy]);
  /** The row that takes the place of one that goes: the next shown one, else the one before it. */
  const neighbour = (id: string, still: (id: string) => boolean = () => true): string | null => {
    const ids = rowsOnPage().map((r) => r.dataset.entry ?? "");
    const at = ids.indexOf(id);
    return [...ids.slice(at + 1), ...ids.slice(0, Math.max(at, 0)).reverse()].find(still) ?? null;
  };
  const setEntries = (change: (current: readonly BankEntry[]) => readonly BankEntry[]) =>
    setRead((current) => (current?.kind === "ready" ? { kind: "ready", entries: change(current.entries) } : current));
  const toSignIn = () => goToSignIn(appHref(base, BANK_PATH), leave);

  /** One write at a time; a second click before the buttons re-render sends nothing. */
  const run = async (work: () => Promise<void>) => {
    if (working.current) return;
    working.current = true;
    setNote(null);
    setRefused(null);
    setBusy(true);
    try { await work(); } finally { working.current = false; setBusy(false); }
  };
  const said = (message: string, ok: boolean, at: string | null = null) => setNote({ text: message, ok, at });
  /** An entry that went leaves the reader, and what there is to say about it, at the row that took its place. */
  const leaveTo = (next: string | null) => { goal.current = next === null ? { to: "title" } : { to: "text", id: next }; };
  const add = (input: BankInput) => run(async () => {
    const result = await saveBankEntry(port, input);
    said(result.kind === "unknown" ? text.unknown : saveEntryMessage(result), result.kind === "saved");
    if (result.kind === "saved") {
      const first = read?.kind === "ready" && read.entries.length === 0;
      setEntries((c) => withEntry(c, result.entry));
      setEditing(null);
      // An empty bank does not tell whether the server knows sharing; its answer with the first entry does.
      if (first && port.courses !== undefined) {
        const next = await port.read().catch((): Load => ({ kind: "unavailable" }));
        if (next.kind === "ready" && next.entries.some((e) => e.id === result.entry.id)) setRead(next);
      }
    }
    if (result.kind === "signedOut") toSignIn();
  });
  /** Closes what is open in this row only, so a text being written elsewhere stays. */
  const close = (id: string) => { setEditing((c) => (c === id ? null : c)); setChoosing((c) => (c === id ? null : c)); };
  const change = ({ id, body }: BankEntry, input: BankInput) => run(async () => {
    const result = await updateBankEntry(port, id, input);
    // Only the sharing actions name the sharing; the form never does.
    const share = input.sharedCourseId !== undefined;
    if (result.kind === "courseNotTaught" && input.sharedCourseId) return setRefused(input.sharedCourseId);
    if (result.kind === "gone") {
      const next = neighbour(id);
      leaveTo(next);
      said(text.goneFor(entryStart(body)), false, next);
      setEntries((c) => withoutEntry(c, id));
      return close(id);
    }
    if (result.kind === "updated") {
      goal.current = { to: share ? "share" : "text", id };
      said(updateMessage(result), true);
      setEntries((c) => withEntry(c, result.entry));
      return close(id);
    }
    if (share) goal.current = { to: input.sharedCourseId === null ? "share" : "choice", id };
    said(result.kind === "unknown" ? (share ? text.unknownShare : text.unknown) : updateMessage(result), false, id);
    if (result.kind === "signedOut") toSignIn();
  });
  const remove = (entry: BankEntry) => run(async () => {
    const result = await removeBankEntry(port, entry.id);
    setConfirming(null);
    if (result.kind === "removed") { leaveTo(neighbour(entry.id)); said(removeMessage(result), true); setEntries((c) => withoutEntry(c, entry.id)); return; }
    goal.current = { to: "text", id: entry.id };
    if (result.kind === "signedOut") { said(text.signedOut, false, entry.id); toSignIn(); return; }
    // A refusal can mean the entry is gone (404 is not told apart by the port): read again and say so when it is.
    if (result.kind === "rejected") {
      const next = await port.read().catch((): Load => ({ kind: "unavailable" }));
      if (next.kind === "ready" && !next.entries.some((e) => e.id === entry.id)) {
        const at = neighbour(entry.id, (id) => next.entries.some((e) => e.id === id));
        leaveTo(at);
        said(text.goneFor(entryStart(entry.body)), false, at);
        return setRead(next);
      }
    }
    said(result.kind === "unknown" ? text.unknown : removeMessage(result), false, entry.id);
  });

  const teacherRead: TeacherRead<readonly BankEntry[]> | null = read === null ? null
    : read.kind === "ready" ? { kind: "ready", value: read.entries } : { kind: "unavailable" };
  // One quiet line under the title: what the bank is, how full it is, and the way back.
  const intro = (
    <div className={styles.intro}>
      <p>{sharing === null ? text.lead : text.leadSharing}</p>
      {read?.kind === "ready" && (
        <p className={styles.count} data-testid="banka-broj"><span className="visually-hidden">{text.countLabel}: </span>{text.count(read.entries.filter(isMine).length, BANK_MAX)}</p>
      )}
      <a className={styles.back} href={appHref(base, "/nastavnik/moji-kolegiji")}>{text.backToCourses}</a>
    </div>
  );

  return (
    <>
    <div ref={page} className={styles.page}>
      <TeacherPage align="start" title={text.title} lead="" notice={intro} loading={text.loading} read={teacherRead} retry={() => setAttempt((n) => n + 1)}
        unavailable={text.unavailable} retryLabel={text.retry}
        actions={(all) => (editing === "new" || !bankHasRoom(all) ? null
          : <Button className={styles.add} busy={busy} onClick={() => { setNote(null); setEditing("new"); }}>{text.add}</Button>)}
        ready={(all) => {
          // Only the kinds the bank really holds are offered, and only when there are two of them to tell apart.
          const kindCounts = BANK_KINDS.map((value) => ({ value, count: all.filter((e) => e.kind === value).length })).filter((k) => k.count > 0);
          const activeKind = kindFilter !== null && kindCounts.some((k) => k.value === kindFilter) ? kindFilter : null;
          const shown = searchBank(all, query, activeKind, categoryFilter);
          const problem = note === null || note.ok ? null : <p className="note" role="alert" data-testid="banka-poruka">{note.text}</p>;
          const inRow = problem !== null && shown.some((e) => e.id === note?.at);
          return (
            <section className={bank.surface} aria-label={text.title} data-testid="banka-stranica">
              {editing === "new" && <EntryForm initial={null} busy={busy} onSubmit={(input) => void add(input)} onCancel={() => setEditing(null)} />}
              {bankHasRoom(all) ? null : <p className="note" role="status" data-testid="banka-puna">{text.limitReached}</p>}
              {note?.ok ? <p className="note" role="status" aria-live="polite" data-testid="banka-poruka">{note.text}</p> : inRow ? null : problem}
              <SearchField fill label={text.search} value={query} onChange={setQuery} />
              <div className={styles.filters}>
                {all.length < 2 || kindCounts.length < 2 ? null : (
                  <CalmFilters label={text.kindFilter} value={activeKind ?? "all"} onChange={(value) => setKindFilter(value === "all" ? null : (value as BankKind))}
                    filters={[
                      { value: "all", label: text.allKinds, count: all.length },
                      ...kindCounts.map((k) => ({ value: k.value, label: kinds.kinds[k.value], count: k.count })),
                    ]} />
                )}
                <CategoryFilter value={categoryFilter} onChange={setCategoryFilter} />
              </div>
              {all.length === 0 ? <p className="note" data-testid="banka-prazno">{text.empty}</p>
                : shown.length === 0 ? <p className="note" data-testid="banka-nema">{text.noMatch}</p> : (
                  <CalmRows label={text.title}>
                    {shown.map((entry) => {
                      const edited = editing === entry.id;
                      const chosen = sharing !== null && choosing === entry.id;
                      const form = edited ? <EntryForm initial={entry} busy={busy} onSubmit={(input) => void change(entry, input)}
                        onCancel={() => { goal.current = { to: "text", id: entry.id }; setEditing(null); }} />
                        : chosen ? <SharePanel sharing={sharing} busy={busy} refused={refused} onShare={(course) => void change(entry, shareInput(entry, course))}
                          onCancel={() => { goal.current = { to: "share", id: entry.id }; setChoosing(null); }} />
                        : null;
                      const told = inRow && note?.at === entry.id ? problem : null;
                      return (
                        <CalmRow key={entry.id} className={edited || chosen ? `${styles.row} ${styles.open}` : styles.row} marks={{ "data-testid": "banka-unos", "data-entry": entry.id }}
                          title={<span tabIndex={-1} data-entry-text="" data-testid="banka-tekst">{entry.body}</span>} meta={text.kindLine(entry.title, entry.label) + categorySuffix(entry) + shareSuffix(shareLine(entry, sharing))}
                          actions={edited || !isMine(entry) ? undefined : (
                            <RowMore label={text.more} name={text.moreFor(entryStart(entry.body))} disabled={busy} actions={[
                              { label: text.edit, run: () => { setNote(null); setChoosing(null); setEditing(entry.id); } },
                              { label: text.remove, danger: true, run: () => { setNote(null); setConfirming(entry); } },
                            ]}>
                              <ShareAction entry={entry} sharing={sharing} open={chosen} busy={busy}
                                onToggle={() => { setNote(null); setRefused(null); setChoosing((c) => (c === entry.id ? null : entry.id)); }} onShare={(course) => void change(entry, shareInput(entry, course))} />
                            </RowMore>
                          )}
                          details={form === null && told === null ? undefined : <>{form}{told}</>} />
                      );
                    })}
                  </CalmRows>
                )}
            </section>
          );
        }}
      />
    </div>
    <Dialog open={confirming !== null} title={text.confirmTitle} dismissible={!busy} onClose={() => setConfirming(null)}
      actions={<>
        <Button busy={busy} onClick={() => { if (confirming !== null) void remove(confirming); }}>{text.confirmRemove}</Button>
        <RowAction disabled={busy} onClick={() => setConfirming(null)}>{text.cancel}</RowAction>
      </>}>
      <p>{text.confirmBody}{confirming?.sharedCourseId ? ` ${text.confirmShared}` : ""}</p>
    </Dialog>
    </>
  );
}
