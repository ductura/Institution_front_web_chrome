"use client";

import { Button, Card, DataTable, Dialog, FileInput, PageFrame, TextArea, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { appHref, homeHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { messagesHr as app } from "../../../../../../../locales/hr.ts";
import { useHost } from "../../../context";
import { DeniedState, LoadAlert } from "../../../states/States";
import styles from "../isvu.module.css";
import { decodeExport, fileLine, MAX_FILE_BYTES, readRosterExport } from "../roster-format";
import { countByStatus, countsSummary, hasNewTeachers, reasonText, statusText } from "./model";
import { teacherImportMessages as t } from "./messages.hr";
import { confirmTeachers, previewTeachers, type Failure, type Rejection, type TeacherImportResult, type TeacherPreview } from "./reads";

type Row = TeacherPreview["rows"][number];
type Shown =
  | { kind: "none" } | { kind: "busy" } | { kind: "preview"; value: TeacherPreview }
  | { kind: "failed"; failure: Failure } | { kind: "rejected"; reason: Rejection } | { kind: "local"; text: string };

/** Where the administrator confirms the teacher role of the imported people (nav: "Korisnici"). */
export const ROLES_PATH = "/ustanova/korisnici";

/**
 * NF-A-UVOZ-NASTAVNIKA-WEB: the administrator's teacher import. A CSV is read in the browser (only the three columns the
 * server needs leave it), the preview imports nobody, the confirmation is a dialog, a failed confirmation keeps the
 * preview, and a finished import links to the confirmation of the roles. 401 goes to sign-in, 403 is the shared denial.
 */
export default function TeacherImportPage({ title = t.title }: { title?: string }) {
  const { base, role } = useHost();
  const [csv, setCsv] = useState("");
  const [shown, setShown] = useState<Shown>({ kind: "none" });
  const [signedOut, setSignedOut] = useState(false);
  const [denied, setDenied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | undefined>(undefined);
  const [result, setResult] = useState<TeacherImportResult | null>(null);
  const [reading, setReading] = useState(false);
  const previewTicket = useRef(0);
  const readTicket = useRef(0);
  const sending = useRef(false);
  const alive = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; previewTicket.current += 1; readTicket.current += 1; };
  }, []);
  useEffect(() => { if (signedOut) goToSignIn(appHref(base, "/ustanova/uvoz-nastavnika")); }, [signedOut, base]);

  const changed = () => { previewTicket.current += 1; setShown({ kind: "none" }); setResult(null); };
  const ready = csv.trim() !== "" && shown.kind !== "busy" && !reading;

  const pickFile = async (file: File | undefined) => {
    if (file === undefined) return;
    const mine = ++readTicket.current; // a later choice wins over a slower earlier one
    changed();
    if (file.size > MAX_FILE_BYTES) { setReading(false); setShown({ kind: "local", text: t.fileTooLarge }); return; }
    setReading(true);
    let text: string | null = null;
    let unreadable = false;
    try { text = decodeExport(await file.arrayBuffer()); } catch { unreadable = true; }
    if (!alive.current || mine !== readTicket.current) return;
    setReading(false);
    changed(); // a preview made meanwhile was for the old text
    if (unreadable) { setShown({ kind: "local", text: t.fileReadError }); return; }
    if (text === null) { setShown({ kind: "local", text: t.fileTooLarge }); return; }
    setCsv(text);
  };

  const runPreview = async () => {
    if (!ready) return;
    const read = readRosterExport(csv, "merlin"); // the same three columns as a student roster: identifier, name, surname
    if (!read.ok) {
      setResult(null);
      setShown({
        kind: "local",
        text: read.reason === "columns"
          ? t.columns.replace("{columns}", read.missing.map((c) => t.columnNames[c]).join(", "))
          : read.reason === "malformed" ? t.malformed : t.invalid,
      });
      return;
    }
    const mine = ++previewTicket.current;
    setShown({ kind: "busy" }); setResult(null);
    const r = await previewTeachers(read.csv);
    if (!alive.current || mine !== previewTicket.current) return; // the input changed meanwhile: this answer is for another list
    if (r.kind === "signedOut") { setSignedOut(true); return; }
    if (r.kind === "denied") { setDenied(true); return; }
    if (r.kind === "ok") {
      setShown({ kind: "preview", value: { ...r.value, rows: r.value.rows.map((row) => ({ ...row, line: fileLine(read, row.line) })) } });
    } else if (r.kind === "rejected") setShown({ kind: "rejected", reason: r.reason });
    else setShown({ kind: "failed", failure: r.kind });
  };

  const runConfirm = async () => {
    if (shown.kind !== "preview" || sending.current) return;
    sending.current = true; setConfirming(true); setConfirmError(undefined);
    const r = await confirmTeachers(shown.value.importId);
    sending.current = false;
    if (!alive.current) return;
    setConfirming(false);
    if (r.kind === "signedOut") { setAsking(false); setSignedOut(true); return; }
    if (r.kind === "denied") { setAsking(false); setDenied(true); return; }
    if (r.kind === "ok") { setAsking(false); setResult(r.value); setShown({ kind: "none" }); return; }
    if (r.kind === "expired" || r.kind === "notFound") { setAsking(false); setShown({ kind: "failed", failure: r.kind }); return; }
    setConfirmError(t.confirmFailed); // the preview stays
  };

  const columns: DataTableColumn<Row>[] = [
    { id: "line", header: t.colLine, cell: (r) => String(r.line) },
    { id: "name", header: t.colName, cell: (r) => `${r.givenName} ${r.familyName}`.trim(), rowHeader: true },
    { id: "id", header: t.colIdentifier, cell: (r) => r.identifier },
    { id: "status", header: t.colStatus, cell: (r) => statusText(r.status) },
    { id: "reason", header: t.colReason, cell: (r) => (r.status === "unsuitable" ? reasonText(r.reason) : t.noReason) },
  ];

  if (signedOut) return null;
  if (denied) return <DeniedState title={app.access.deniedTitle} backLabel={app.access.backToOwn} backHref={appHref(base, homeHref(role))} />;
  const failureText = (f: Failure): string => (f === "expired" ? t.expired : f === "notFound" ? t.notFound : t.readError);

  return (
    <PageFrame title={title} lede={t.lead}>
      <Card level={2} title={t.cardTitle}>
        <div className={styles.stack}>
          <div className={styles.stack}>
            <label htmlFor="teacher-file">{t.fileLabel}</label>
            <FileInput id="teacher-file" name="teacher-file" accept=".csv,.txt,text/csv,text/plain"
              onChange={(e) => { void pickFile(e.currentTarget.files?.[0]); }} />
          </div>
          <TextArea label={t.csvLabel} hint={t.csvHint} name="teacher-csv" rows={8} value={csv}
            onChange={(e) => { changed(); setCsv(e.currentTarget.value); }} />
          <div className={styles.row}>
            <Button busy={shown.kind === "busy"} aria-disabled={ready ? undefined : true} onClick={() => void runPreview()}>
              {shown.kind === "busy" ? t.previewing : t.preview}
            </Button>
          </div>
          {shown.kind === "busy" && <p role="status">{t.previewing}</p>}
          {shown.kind === "rejected" && <LoadAlert body={shown.reason === "columns" ? t.columns.replace("{columns}", Object.values(t.columnNames).join(", ")) : shown.reason === "tooManyRows" ? t.tooManyRows : shown.reason === "malformed" ? t.malformed : t.invalid} />}
          {shown.kind === "local" && <LoadAlert body={shown.text} />}
          {shown.kind === "failed" && (
            <div className={styles.stack}>
              <LoadAlert body={failureText(shown.failure)} />
              {(shown.failure === "expired" || shown.failure === "notFound") && <div className={styles.row}><Button onClick={() => void runPreview()}>{t.newPreview}</Button></div>}
              {shown.failure === "unavailable" && <div className={styles.row}><Button onClick={() => void runPreview()}>{t.retry}</Button></div>}
            </div>
          )}
          {shown.kind === "preview" && (() => {
            const counts = countByStatus(shown.value.rows);
            return (
              <section aria-label={t.previewHeading} className={styles.stack}>
                <h3>{t.previewHeading}</h3>
                <ul className={styles.counts}>{countsSummary(counts).map((c) => <li key={c}>{c}</li>)}</ul>
                <DataTable caption={t.caption} columns={columns} rows={shown.value.rows} rowKey={(r) => `${r.line}:${r.identifier}`} empty={t.emptyList} />
                {hasNewTeachers(counts)
                  ? <Button onClick={() => { setConfirmError(undefined); setAsking(true); }}>{t.confirm}</Button>
                  : <p role="status">{counts.total === 0 ? t.emptyList : t.noNew}</p>}
              </section>
            );
          })()}
          {result !== null && (
            <section aria-label={t.resultHeading} className={styles.stack}>
              <h3>{t.resultHeading}</h3>
              <ul className={styles.counts}>
                <li>{t.result.imported(result.imported)}</li>
                <li>{t.result.alreadyImported(result.alreadyImported)}</li>
              </ul>
              {result.alreadyConfirmed && <p role="status">{t.alreadyConfirmed}</p>}
              <p>{t.rolesLinkHint}</p>
              <p><a href={appHref(base, ROLES_PATH)}>{t.rolesLink}</a></p>
            </section>
          )}
        </div>
      </Card>
      <Dialog open={asking && shown.kind === "preview"} title={t.dialogTitle} dismissible={!confirming}
        onClose={() => setAsking(false)}
        actions={<>
          <Button tone="secondary" onClick={() => { if (!confirming) setAsking(false); }} aria-disabled={confirming || undefined}>{t.dialogCancel}</Button>
          <Button busy={confirming} onClick={() => void runConfirm()}>{confirming ? t.confirming : t.dialogConfirm}</Button>
        </>}>
        <p>{shown.kind === "preview" ? t.dialogBody(countByStatus(shown.value.rows).new) : ""}</p>
        {confirmError !== undefined && <LoadAlert body={confirmError} />}
      </Dialog>
    </PageFrame>
  );
}
