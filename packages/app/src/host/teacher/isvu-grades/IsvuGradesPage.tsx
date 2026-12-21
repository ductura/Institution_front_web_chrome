"use client";

import { Button, Card, DataTable, Dialog, Notice, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useMemo, useRef, useState } from "react";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { LoadAlert } from "../../states/States";
import { alphabeticalStudents, buildBatch, countByRowStatus, isValidSourceKey, parseGradeInput, studentName } from "./grade-model";
import styles from "./isvu-grades.module.css";
import { isvuGradesMessages as m } from "./messages.hr";
import { confirmExport, previewExport, readStudents, type CourseStudent, type ExportPreview, type ExportResult, type Failure } from "./reads";

type Load = "loading" | "ready" | "empty" | Failure;
type Shown =
  | { kind: "none" }
  | { kind: "busy" }
  | { kind: "preview"; value: ExportPreview; requestKey: string }
  | { kind: "failed"; failure: Failure };

const newKey = (): string => globalThis.crypto.randomUUID();

/**
 * NF-N-ISVU-OCJ-WEB: the teacher types every grade; a preview sends nothing; the confirmation is a dialog with a sentence;
 * an unclear answer keeps the preview and the same request key, so a repeat can never send twice (the server replays).
 * No average, sum or grouping by grade; the list is alphabetical. State changes only after the server's answer (B-6).
 */
export default function IsvuGradesPage({ courseId, onForbidden }: { readonly courseId: string; readonly onForbidden?: () => void }) {
  const { base } = useHost();
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [students, setStudents] = useState<readonly CourseStudent[]>([]);
  const [entries, setEntries] = useState<Readonly<Record<string, string>>>({});
  const [sourceKey, setSourceKey] = useState("");
  const [shown, setShown] = useState<Shown>({ kind: "none" });
  const [asking, setAsking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState(false);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [edited, setEdited] = useState(false);
  const alive = useRef(false);
  const sending = useRef(false);
  const ticket = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; ticket.current += 1; };
  }, []);

  useEffect(() => {
    const mine = ++ticket.current;
    setLoad("loading");
    void readStudents(courseId).then((r) => {
      if (!alive.current || mine !== ticket.current) return;
      if (r.kind !== "ok") { setLoad(r.kind); return; }
      setStudents(r.value);
      setLoad(r.value.length === 0 ? "empty" : "ready");
    });
  }, [courseId, attempt]);
  useEffect(() => {
    if (load === "signedOut") goToSignIn(appHref(base, `/nastavnik/moji-kolegiji/${encodeURIComponent(courseId)}/izvoz-ocjena-u-isvu`));
    if (load === "forbidden") onForbidden?.();
  }, [load, base, courseId, onForbidden]);

  const list = useMemo(() => alphabeticalStudents(students), [students]);
  const nameOf = useMemo(() => new Map(students.map((s) => [s.studentId, studentName(s)] as const)), [students]);

  const invalidate = () => { ticket.current += 1; setShown({ kind: "none" }); setResult(null); setFormError(undefined); setAsking(false); };
  const setEntry = (id: string, value: string) => {
    if (shown.kind === "preview") setEdited(true); else setEdited(false);
    invalidate();
    setEntries((e) => ({ ...e, [id]: value }));
  };
  const setKey = (value: string) => { setEdited(shown.kind === "preview"); invalidate(); setSourceKey(value); };

  const runPreview = async () => {
    if (shown.kind === "busy") return;
    const key = sourceKey.trim();
    if (!isValidSourceKey(key)) { setFormError(key === "" ? m.selectSourceFirst : m.invalidSourceKey); return; }
    const batch = buildBatch(Object.fromEntries(list.map((s) => [s.studentId, entries[s.studentId] ?? ""] as const))); // alphabetical, never by grade
    if (!batch.ok) { setFormError(m.invalidRows); return; }
    if (batch.rows.length === 0) { setFormError(m.noGrades); return; }
    const mine = ++ticket.current;
    setFormError(undefined); setEdited(false); setResult(null); setShown({ kind: "busy" });
    const r = await previewExport(courseId, key, batch.rows);
    if (!alive.current || mine !== ticket.current) return;
    if (r.kind === "signedOut" || r.kind === "forbidden") { setLoad(r.kind); return; }
    setShown(r.kind === "ok" ? { kind: "preview", value: r.value, requestKey: newKey() } : { kind: "failed", failure: r.kind });
  };

  const runConfirm = async () => {
    if (shown.kind !== "preview" || sending.current) return;
    sending.current = true; setConfirming(true); setConfirmError(false);
    const r = await confirmExport(courseId, shown.value.exportId, shown.requestKey);
    sending.current = false;
    if (!alive.current) return;
    setConfirming(false);
    if (r.kind === "signedOut" || r.kind === "forbidden") { setAsking(false); setLoad(r.kind); return; }
    if (r.kind === "ok") { setAsking(false); setResult(r.value); setShown({ kind: "none" }); return; }
    if (r.kind === "expired" || r.kind === "disabled" || r.kind === "alreadyConfirmed" || r.kind === "notFound") { setAsking(false); setShown({ kind: "failed", failure: r.kind }); return; }
    setConfirmError(true); // unclear: the preview and its request key stay, the next try repeats the same key
  };

  const failureText = (f: Failure): string =>
    f === "expired" ? m.expired : f === "disabled" ? m.disabled : f === "alreadyConfirmed" ? m.alreadyConfirmed : f === "notFound" ? m.forbidden : m.readError;

  const columns: DataTableColumn<CourseStudent>[] = [
    { id: "student", header: m.colStudent, cell: (s) => studentName(s), rowHeader: true },
    {
      id: "grade", header: m.colGrade,
      cell: (s) => {
        const raw = entries[s.studentId] ?? "";
        const parsed = parseGradeInput(raw);
        return (
          <input className={styles.gradeInput} name={`grade-${s.studentId}`} inputMode="numeric" autoComplete="off" maxLength={3}
            aria-label={m.gradeFor(studentName(s))} aria-invalid={parsed.ok ? undefined : true}
            value={raw} onChange={(e) => setEntry(s.studentId, e.target.value)} />
        );
      },
    },
  ];
  const previewColumns: DataTableColumn<ExportPreview["rows"][number]>[] = [
    { id: "student", header: m.colStudent, cell: (r) => nameOf.get(r.studentId) ?? "", rowHeader: true },
    { id: "grade", header: m.colGrade, cell: (r) => `${r.grade} (${m.gradeNames[r.grade] ?? ""})` },
    { id: "status", header: m.colStatus, cell: (r) => m.rowStatus[r.rowStatus] ?? "" },
  ];
  const previewRows = shown.kind === "preview"
    ? alphabeticalStudents(shown.value.rows.map((r) => ({ ...r, ...splitName(students, r.studentId) })))
    : [];

  if (load === "signedOut" || load === "forbidden") return null;

  return (
    <div className={styles.stack}>
      <Notice tone="warn">{m.trialNotice}</Notice>
      <p>{m.lead}</p>
      <p>{m.workingGradeNotice}</p>
      {load === "loading" && <p role="status">{m.loading}</p>}
      {load === "empty" && <p role="status">{m.empty}</p>}
      {load === "disabled" && <LoadAlert body={m.disabled} />}
      {load === "notFound" && <LoadAlert body={m.forbidden} />}
      {(load === "unavailable" || load === "expired" || load === "alreadyConfirmed") && (
        <LoadAlert body={m.readError} retry={{ label: m.retry, onRetry: () => setAttempt((n) => n + 1) }} />
      )}
      {load === "ready" && (
        <>
          <Card title={m.studentsHeading} level={2}>
            <div className={styles.stack}>
              <TextField label={m.sourceKeyLabel} hint={m.sourceKeyHint} name="sourceKey" value={sourceKey} maxLength={64} autoComplete="off"
                onChange={(e) => setKey(e.target.value)} />
              <DataTable caption={m.studentsHeading} columns={columns} rows={list} rowKey={(s) => s.studentId} empty={m.empty} />
              {edited && <p role="status">{m.editedAfterPreview}</p>}
              {formError !== undefined && <LoadAlert body={formError} />}
              {shown.kind === "failed" && <LoadAlert body={failureText(shown.failure)} />}
              <div className={styles.row}>
                <Button busy={shown.kind === "busy"} aria-disabled={shown.kind === "busy" ? true : undefined} onClick={() => void runPreview()}>
                  {shown.kind === "busy" ? m.previewing : shown.kind === "failed" && shown.failure === "expired" ? m.newPreview : m.preview}
                </Button>
              </div>
              <p>{m.nothingSentYet}</p>
            </div>
          </Card>
          {shown.kind === "preview" && (
            <Card title={m.previewHeading} level={2}>
              <div className={styles.stack}>
                <p>{m.counts(shown.value.counts.ready, shown.value.counts.notEnrolled)}</p>
                <DataTable caption={m.previewCaption} columns={previewColumns} rows={previewRows} rowKey={(r) => r.studentId} empty={m.noGrades} />
                <div className={styles.row}>
                  <Button onClick={() => { setConfirmError(false); setAsking(true); }}>{m.confirm}</Button>
                </div>
              </div>
            </Card>
          )}
          {result !== null && (
            <Card title={m.resultHeading} level={2}>
              <p role="status">{m.sent(result.sent)}</p>
              {result.replayed && <p role="status">{m.alreadyConfirmed}</p>}
            </Card>
          )}
          <Dialog open={asking && shown.kind === "preview"} title={m.confirmDialogTitle} dismissible={!confirming} onClose={() => setAsking(false)}
            actions={<>
              <Button tone="secondary" onClick={() => setAsking(false)} aria-disabled={confirming || undefined}>{m.cancel}</Button>
              <Button busy={confirming} onClick={() => void runConfirm()}>{confirming ? m.confirming : m.confirm}</Button>
            </>}>
            <p>{m.confirmSentence}</p>
            {confirmError && <LoadAlert body={m.confirmFailed} />}
          </Dialog>
        </>
      )}
    </div>
  );
}

function splitName(students: readonly CourseStudent[], id: string): { givenName: string; familyName: string } {
  const s = students.find((x) => x.studentId === id);
  return { givenName: s?.givenName ?? "", familyName: s?.familyName ?? "" };
}
