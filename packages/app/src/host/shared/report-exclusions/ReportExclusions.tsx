"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button, DataTable, Select, TextArea, type DataTableColumn } from "@ductura/ui";

import { useRegion } from "../../settings/region/use-region";

import { exclusionText as t } from "./messages.hr";
import {
  activeKeys, checkText, exclusionRows, labelMap, reasonOptions,
  type Candidate, type Exclusion, type ExclusionReason, type ExclusionRow,
} from "./model";
import { defaultExclusionsPort, type ActionOutcome, type CandidatesRead, type ExclusionsPort, type ExclusionsRead } from "./port";

const COLUMNS: readonly DataTableColumn<ExclusionRow>[] = [
  { id: "item", header: t.colItem, cell: (row) => row.item },
  { id: "reason", header: t.colReason, cell: (row) => `${row.reason}: ${row.text}` },
  { id: "excluded", header: t.colExcluded, cell: (row) => row.excluded },
  { id: "status", header: t.colStatus, cell: (row) => (row.active ? t.statusActive : `${t.statusRestored}. ${row.restored ?? ""}`) },
];

const MESSAGES: Record<Exclude<ActionOutcome, "ok">, string> = {
  signedOut: t.signedOut, notFound: t.notFound, forbidden: t.forbidden, conflict: t.conflict, invalid: t.invalid, unavailable: t.failed,
  unconfirmed: t.unconfirmed,
};

/**
 * The history of exclusions from the report of one work (IZVJ-UKLONI-IZVOR-LOGIKA). The student and every reader see
 * the same record; `canEdit` (the teacher's map) adds the form to exclude an item and the button to restore one,
 * each with a mandatory reason. The server decides who may write (403/404 are shown honestly); the report itself is
 * never changed. Without any exclusion and without the right to write, the section does not exist.
 */
export default function ReportExclusions({ documentId, canEdit = false, port = defaultExclusionsPort, level = 3, panel = false }: {
  documentId: string; canEdit?: boolean; port?: ExclusionsPort; level?: 2 | 3; panel?: boolean;
}) {
  const [list, setList] = useState<ExclusionsRead | null>(null);
  const [candidates, setCandidates] = useState<CandidatesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  // A new work starts from nothing; a refresh of the same work keeps what is drawn, so no message is lost to a remount.
  useEffect(() => { setList(null); setCandidates(null); }, [documentId]);
  useEffect(() => {
    let active = true;
    void port.list(documentId).then((read) => { if (active) setList(read); });
    return () => { active = false; };
  }, [port, documentId, attempt]);
  const wanted = canEdit || (list?.kind === "ready" && list.exclusions.length > 0);
  useEffect(() => {
    if (!wanted) return undefined;
    let active = true;
    void port.candidates(documentId).then((read) => { if (active) setCandidates(read); });
    return () => { active = false; };
  }, [port, documentId, wanted, attempt]);
  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  return (
    <ReportExclusionsView list={list} candidates={candidates} canEdit={canEdit} level={level} panel={panel} onRetry={refresh}
      onExclude={async (candidate, reason, text) => { const outcome = await port.exclude(documentId, candidate.target, reason, text); if (outcome === "ok" || outcome === "conflict") refresh(); return outcome; }}
      onRestore={async (exclusionId, text) => { const outcome = await port.restore(documentId, exclusionId, text); if (outcome === "ok" || outcome === "conflict") refresh(); return outcome; }} />
  );
}

type Notice = { readonly tone: "status" | "alert"; readonly text: string };

/** The message of the last action; it takes the focus, since the control that sent it may be gone after the refresh. */
function NoticeLine({ notice }: { notice: Notice | null }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (notice !== null) ref.current?.focus(); }, [notice]);
  if (notice === null) return null;
  return <p ref={ref} tabIndex={-1} className="note" role={notice.tone} data-report-exclusions-notice={notice.tone}>{notice.text}</p>;
}

/** Loading, a failed sign-in and a missing work draw nothing (the surrounding screen says those); no history and no right to write: nothing. */
export function ReportExclusionsView({ list, candidates, canEdit, onRetry, onExclude, onRestore, level = 3, panel = false }: {
  list: ExclusionsRead | null; candidates: CandidatesRead | null; canEdit: boolean; onRetry: () => void;
  onExclude: (candidate: Candidate, reason: ExclusionReason, text: string) => Promise<ActionOutcome>;
  onRestore: (exclusionId: string, text: string) => Promise<ActionOutcome>;
  level?: 2 | 3; panel?: boolean;
}) {
  const region = useRegion("hr");
  const [notice, setNotice] = useState<Notice | null>(null);
  const Heading = level === 2 ? "h2" : "h3";
  const panelClass = panel ? "sec-panel" : undefined;
  if (list === null || list.kind === "signedOut" || list.kind === "notFound") return null;
  if (list.kind === "unavailable") {
    return (
      <div data-report-exclusions="unavailable" className={panelClass}>
        <p className="note" role="alert">{t.unavailable}</p>
        <Button tone="secondary" onClick={onRetry}>{t.retry}</Button>
      </div>
    );
  }
  const list_: readonly Exclusion[] = list.exclusions;
  if (list_.length === 0 && !canEdit) return null;
  // Success and 409 both make the record be read again, which can remove the control that sent the action (the last
  // free item, a restored row), so both are said here, above the parts that change, and never on the form itself.
  const said = (outcome: ActionOutcome, success: string): Notice | null =>
    outcome === "ok" ? { tone: "status", text: success } : outcome === "conflict" ? { tone: "alert", text: t.conflict } : null;
  const exclude: typeof onExclude = async (c, r, x) => { setNotice(null); const o = await onExclude(c, r, x); setNotice(said(o, t.done)); return o; };
  const restore: typeof onRestore = async (id, x) => { setNotice(null); const o = await onRestore(id, x); setNotice(said(o, t.restoredDone)); return o; };
  const pool = candidates?.kind === "ready" ? candidates.candidates : [];
  const rows = exclusionRows(list_, labelMap(pool), region);
  return (
    <section aria-labelledby="report-exclusions-h" data-report-exclusions="ready" className={panelClass}>
      <Heading id="report-exclusions-h">{t.heading}</Heading>
      <p className="note">{t.intro}</p>
      <p className="note">{t.neutral}</p>
      {rows.length === 0 ? <p data-report-exclusions-none>{t.none}</p> : (
        <DataTable caption={t.historyCaption} columns={COLUMNS} rows={rows} rowKey={(row) => row.exclusionId} empty={t.none} />
      )}
      <NoticeLine notice={notice} />
      {canEdit && (
        <>
          <RestoreList exclusions={list_} rows={rows} onRestore={restore} />
          <ExcludeForm candidates={candidates} active={activeKeys(list_)} onExclude={exclude} />
        </>
      )}
    </section>
  );
}

function RestoreList({ exclusions, rows, onRestore }: {
  exclusions: readonly Exclusion[]; rows: readonly ExclusionRow[]; onRestore: (id: string, text: string) => Promise<ActionOutcome>;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = exclusions.filter((e) => e.restoration === null);
  if (active.length === 0) return null;
  const submit = async (id: string) => {
    const check = checkText(text);
    if (!check.ok) { setError(check.error === "empty" ? t.needText : check.error === "tooLong" ? t.tooLong : t.badChars); return; }
    setBusy(true);
    const outcome = await onRestore(id, check.text);
    setBusy(false);
    if (outcome === "ok" || outcome === "conflict") { setOpen(null); setText(""); setError(null); return; }
    setError(MESSAGES[outcome]);
  };
  return (
    <div data-report-exclusions-restore>
      {active.map((e) => (
        <div key={e.exclusionId}>
          <Button tone="secondary" disabled={busy} onClick={() => { setOpen(open === e.exclusionId ? null : e.exclusionId); setText(""); setError(null); }}
            aria-label={`${t.restore}: ${rows.find((r) => r.exclusionId === e.exclusionId)?.item ?? ""}`}>{t.restore}</Button>
          {open === e.exclusionId && (
            <form onSubmit={(event) => { event.preventDefault(); void submit(e.exclusionId); }}>
              <TextArea label={t.restoreTextLabel} hint={t.textHint} value={text} onChange={(event) => setText(event.currentTarget.value)} error={error ?? undefined} busy={busy} />
              <Button type="submit" disabled={busy}>{t.restoreConfirm}</Button>{" "}
              <Button tone="secondary" disabled={busy} onClick={() => { setOpen(null); setError(null); }}>{t.cancel}</Button>
            </form>
          )}
        </div>
      ))}
    </div>
  );
}

function ExcludeForm({ candidates, active, onExclude }: {
  candidates: CandidatesRead | null; active: ReadonlySet<string>;
  onExclude: (candidate: Candidate, reason: ExclusionReason, text: string) => Promise<ActionOutcome>;
}) {
  const [key, setKey] = useState("");
  const [reason, setReason] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (candidates === null) return null;
  if (candidates.kind !== "ready") return <p className="note" role="alert" data-report-exclusions-candidates="unavailable">{t.unavailable}</p>;
  // An item with an active exclusion is not offered again (the server answers 409); a restored one is.
  const free = candidates.candidates.filter((c) => !active.has(c.key));
  if (free.length === 0) return <p className="note" data-report-exclusions-candidates="none">{t.noCandidates}</p>;
  const submit = async () => {
    const candidate = free.find((c) => c.key === key);
    const check = checkText(text);
    const message = candidate === undefined ? t.needItem : reason === "" ? t.needReason
      : !check.ok ? (check.error === "empty" ? t.needText : check.error === "tooLong" ? t.tooLong : t.badChars) : null;
    if (message !== null || candidate === undefined || !check.ok) { setError(message); return; }
    setBusy(true);
    const outcome = await onExclude(candidate, reason as ExclusionReason, check.text);
    setBusy(false);
    if (outcome === "ok" || outcome === "conflict") { setKey(""); setReason(""); setText(""); setError(null); return; }
    setError(MESSAGES[outcome]);
  };
  return (
    <form data-report-exclusions-form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <h4>{t.formHeading}</h4>
      <Select label={t.itemLabel} placeholder={t.itemPlaceholder} value={key} onChange={(event) => setKey(event.currentTarget.value)}
        options={free.map((c) => ({ value: c.key, label: c.label }))} busy={busy} />
      <Select label={t.reasonLabel} placeholder={t.reasonPlaceholder} value={reason} onChange={(event) => setReason(event.currentTarget.value)}
        options={reasonOptions} busy={busy} />
      <TextArea label={t.textLabel} hint={t.textHint} value={text} onChange={(event) => setText(event.currentTarget.value)} busy={busy} />
      {error !== null && <p className="note" role="alert" data-report-exclusions-error>{error}</p>}
      <Button type="submit" disabled={busy}>{t.exclude}</Button>
    </form>
  );
}
