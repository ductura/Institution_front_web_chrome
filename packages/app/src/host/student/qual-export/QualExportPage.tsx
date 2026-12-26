"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Select } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { RuledTable } from "../../shared/ruled-table/RuledTable";
import study from "../study/study.module.css";
import styles from "./QualExportPage.module.css";
import { qualExportText as t } from "./messages.hr";
import { countsByCode, CSV_CODEBOOK_FILE, CSV_SEGMENTS_FILE, JSON_FILE, toCodebookCsv, toJson, toSegmentsCsv, totalSegments } from "./model";
import { readExport, readMaterialChoices, type ExportRead, type MaterialChoice } from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();
const ALL = "";

/**
 * Student: "Izvoz kodiranja" (WEB-V18-KODIRANJE-IZVOZ). The student's own codebook and marked passages as JSON
 * and CSV, built on the device from the server's answer, with the counts in the order of the codebook (never by
 * size). Private to the student; another's material is "not found". No suggestion of codes (V18-3). Loading,
 * error and empty are three different states, and the note of a download follows only the file being prepared.
 * `call` is for tests.
 */
export default function QualExportPage({ call = defaultCall }: { call?: () => Api }) {
  const { base } = useHost();
  const here = appHref(base, "/student/izvoz-kodiranja");
  const [scope, setScope] = useState(ALL);
  const [choices, setChoices] = useState<readonly MaterialChoice[]>([]);
  const [read, setRead] = useState<ExportRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);

  // The materials only fill the choice; where they cannot be read the export of all material still works.
  useEffect(() => {
    let live = true;
    void readMaterialChoices(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "ok") setChoices(result.materials);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    setRead(null);
    void readExport(call(), scope === ALL ? null : scope).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "notFound" && scope !== ALL) {
        // The material is gone (or was never the student's): back to all of it, with a note.
        setChoices((all) => all.filter((m) => m.id !== scope));
        setScope(ALL);
        setNote({ tone: "alert", text: t.scopeGone });
        return;
      }
      setRead(result);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the scope and the attempt are what ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const backLink = { href: appHref(base, "/student/moji-zadaci"), label: t.back, inBar: true } as const;

  const page = (children: ReactNode) => <LookPage title={t.title} sub={t.lead} back={backLink}>{children}</LookPage>;

  if (read === null || read.kind === "signedOut") return page(<div className={look.state}><ListSkeleton label={t.loading} /></div>);
  if (read.kind === "unavailable" || read.kind === "notFound") return page(<div className={look.state}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: reload }} /></div>);

  const data = read.data;
  const counts = countsByCode(data);
  const empty = data.codebook.length === 0 && data.segments.length === 0;

  function offer(build: () => string, type: string, file: string) {
    try {
      downloadBlob(new Blob([build()], { type }), file);
      setNote({ tone: "status", text: t.downloaded });
    } catch {
      setNote({ tone: "alert", text: t.downloadFailed });
    }
  }

  const files = [
    { label: t.downloadJson, file: JSON_FILE, kind: "JSON", run: () => offer(() => toJson(data), "application/json;charset=utf-8", JSON_FILE) },
    { label: t.downloadCsvSegments, file: CSV_SEGMENTS_FILE, kind: "CSV", run: () => offer(() => toSegmentsCsv(data, t.csvSegmentsHead), "text/csv;charset=utf-8", CSV_SEGMENTS_FILE) },
    { label: t.downloadCsvCodebook, file: CSV_CODEBOOK_FILE, kind: "CSV", run: () => offer(() => toCodebookCsv(data, t.csvCodebookHead), "text/csv;charset=utf-8", CSV_CODEBOOK_FILE) },
  ];
  const told = note === null ? null : note.tone === "alert" ? <p role="alert">{note.text}</p> : <p role="status">{note.text}</p>;
  const scoped = choices.length > 0 && (
    <Select label={t.scopeLabel} value={scope} options={[{ value: ALL, label: t.scopeAll }, ...choices.map((m) => ({ value: m.id, label: m.title }))]}
      onChange={(e) => { setNote(null); setScope(e.target.value); }} />
  );
  if (empty) return page(<div className={look.state}>{told}<p><strong>{t.empty.title}</strong></p><p className={look.quiet}>{t.empty.body}</p>{scoped && scope !== ALL ? <div className={study.fields}>{scoped}</div> : null}</div>);

  return page(
    <div className={look.desk}>
      <div className={`${study.fields} ${styles.left}`}>
        {scoped}
        <section className={look.items} aria-label={t.downloadTitle}>
          <h2>{t.downloadTitle}</h2>
          <ul>
            {files.map(({ label, file, kind, run }) => (
              <li key={file} className={`${look.row} ${styles.file}`}>
                <FileMark kind={kind} />
                <span><button type="button" onClick={run}>{label}</button><span className={study.fine}>{file}</span></span>
              </li>
            ))}
          </ul>
        </section>
        {told}
        <p className={study.fine}>{t.fileNote}</p>
      </div>
      <section className={styles.sheet} aria-label={t.countsTitle}>
        <h2>{t.countsTitle}</h2>
        <p className={study.fine}>{t.countsHint}</p>
        {/* The codebook's order, never by size (V18-8). */}
        <RuledTable caption={t.countsCaption} hideCaption rows={counts} rowKey={(c) => c.code} empty={t.empty.title}
          columns={[
            { id: "code", header: t.colCode, rowHeader: true, cell: (c) => <span className={`${look.course} ${styles.name}`} data-slot={counts.indexOf(c) % 6}>{c.name}</span> },
            { id: "description", header: t.colDescription, cell: (c) => (c.description === "" ? <span className={study.fine}>{t.noDescription}</span> : c.description) },
            { id: "n", header: t.colCount, numeric: true, cell: (c) => <b className={styles.count}>{c.n}</b> },
          ]} />
        <p className={study.fine}>{t.summary.replace("{codes}", String(counts.length)).replace("{segments}", String(totalSegments(data)))}</p>
      </section>
    </div>,
  );
}

/** A small sheet with the kind of the file on it. */
const FileMark = ({ kind }: { kind: string }) => (
  <svg className={styles.mark} viewBox="0 0 30 40" aria-hidden="true">
    <path d="M.5 0H23L30 7V39.500a.5.5 0 0 1-.5.5H.5a.5.5 0 0 1-.5-.5V.5A.5.5 0 0 1 .5 0Z" />
    <path d={kind === "CSV" ? "M5 11h20v13H5zM5 15.500h20M5 19.700h20M12 11v13" : "M12 11c-3 0-1 5.500-4 6.500 3 1 1 6.500 4 6.500M18 11c3 0 1 5.500 4 6.500-3 1-1 6.500-4 6.500"} />
    <text x="15" y="34.500" textAnchor="middle">{kind}</text>
  </svg>
);
