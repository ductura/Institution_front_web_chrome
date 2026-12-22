"use client";

import { Button, Card, DataTable, PageFrame, Select, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { appHref, homeHref } from "@/components/index";
import { goToSignIn } from "@/client/api";
import { downloadBlob } from "../../../../../../../src/components/editor/EarlierDraft";

import { messagesHr as app } from "../../../../../../../locales/hr.ts";
import { useHost } from "../../../context";
import { useRegion } from "../../../settings/region/use-region";
import { DeniedState, LoadAlert } from "../../../states/States";
import { thesisReportMessages as t } from "./messages.hr";
import { asYearFilter, cellText, isEmptyReport, yearOptions, type Cell, type Report, type StageRow, type TermRow, type TypeRow, type YearRow } from "./model";
import { readReport, readReportCsv } from "./read";

type Status = "loading" | "ready" | "signedOut" | "denied" | "unavailable";
type Download = "idle" | "busy" | "done" | "failed";

const show = (cell: Cell) => cellText(cell, t);

/**
 * NF-A-IZVJESCE-DEKANAT-WEB: the dean's report, the aggregate tables of institution.thesis-report.get with an academic
 * year filter and the server's own CSV of the same filter. Nothing is added up here; a failed or partial answer shows
 * no table. No names, no per-person figures, no assistant use, no cost, no risk, no rank.
 */
export default function ThesisReportPage({ title = t.title }: { title?: string }) {
  const { base, role } = useHost();
  const region = useRegion("hr");
  const [year, setYear] = useState("");
  const [years, setYears] = useState<readonly string[]>([]);
  const [report, setReport] = useState<Report | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const [download, setDownload] = useState<Download>("idle");
  const ticket = useRef(0);

  useEffect(() => {
    const mine = ++ticket.current;
    setStatus("loading"); setReport(null); setDownload("idle");
    void readReport(year).then((r) => {
      if (mine !== ticket.current) return;
      if (r.kind === "ready") {
        setReport(r.report);
        if (year === "") setYears(yearOptions(r.report));
        setStatus("ready");
      } else setStatus(r.kind);
    });
  }, [year, attempt]);
  useEffect(() => {
    if (status === "signedOut") goToSignIn(appHref(base, "/ustanova/izvjesce-za-dekanat"));
  }, [status, base]);

  const save = async () => {
    if (download === "busy") return;
    const mine = ticket.current;
    setDownload("busy");
    const r = await readReportCsv(year);
    if (mine !== ticket.current) return;
    if (r.kind === "ready") {
      downloadBlob(new Blob([r.bytes], { type: "text/csv" }), r.fileName);
      setDownload("done");
    } else if (r.kind === "signedOut" || r.kind === "denied") setStatus(r.kind);
    else setDownload("failed");
  };

  const yearColumns: DataTableColumn<YearRow>[] = [
    { id: "year", header: t.years.year, cell: (r) => r.academicYear, rowHeader: true },
    { id: "works", header: t.years.works, cell: (r) => show(r.works) },
    { id: "submitted", header: t.years.submitted, cell: (r) => show(r.submitted) },
    { id: "defended", header: t.years.defended, cell: (r) => show(r.defended) },
    { id: "courses", header: t.years.courses, cell: (r) => show(r.courses) },
    { id: "active", header: t.years.activeAssignments, cell: (r) => show(r.activeAssignments) },
  ];
  const typeColumns: DataTableColumn<TypeRow>[] = [
    { id: "type", header: t.types.type, cell: (r) => t.workTypes[r.workType], rowHeader: true },
    { id: "works", header: t.types.works, cell: (r) => show(r.works) },
    { id: "submitted", header: t.types.submitted, cell: (r) => show(r.submitted) },
    { id: "defended", header: t.types.defended, cell: (r) => show(r.defended) },
  ];
  const stageColumns: DataTableColumn<StageRow>[] = [
    { id: "stage", header: t.stagesTable.stage, cell: (r) => t.stages[r.stage], rowHeader: true },
    { id: "works", header: t.stagesTable.works, cell: (r) => show(r.works) },
  ];
  const termColumns: DataTableColumn<TermRow>[] = [
    { id: "name", header: t.terms.name, cell: (r) => r.name, rowHeader: true },
    { id: "startsOn", header: t.terms.startsOn, cell: (r) => region.date(`${r.startsOn}T12:00:00`) },
    { id: "works", header: t.terms.works, cell: (r) => show(r.works) },
    { id: "defended", header: t.terms.defended, cell: (r) => show(r.defended) },
  ];

  // 401 goes to sign-in without any text on the page; 403 is the shared "no access" state.
  if (status === "signedOut") return null;
  if (status === "denied") {
    return <DeniedState title={app.access.deniedTitle} backLabel={app.access.backToOwn} backHref={appHref(base, homeHref(role))} />;
  }

  return (
    <PageFrame title={title} lede={t.lead}>
      <Card level={2} title={t.title}>
        <Select
          label={t.yearLabel} name="academicYear" value={year} placeholder={t.yearAll}
          onChange={(e) => setYear(asYearFilter(e.target.value))}
          options={(year !== "" && !years.includes(year) ? [year, ...years] : years).map((y) => ({ value: y, label: y }))}
        />
        {status === "loading" && <p role="status">{t.loading}</p>}
        {status === "unavailable" && <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />}
        {status === "ready" && report !== null && (
          <>
            <Button tone="secondary" busy={download === "busy"} onClick={() => void save()}>{download === "busy" ? t.downloading : t.download}</Button>
            {download === "failed" && <LoadAlert body={t.downloadFailed} />}
            {download === "done" && <p role="status">{t.downloadDone}</p>}
            {isEmptyReport(report) ? <p role="status">{t.empty}</p> : (
              <>
                <DataTable caption={t.years.caption} columns={yearColumns} rows={report.academicYears} rowKey={(r) => r.academicYear} empty={t.empty} />
                <DataTable caption={t.types.caption} columns={typeColumns} rows={report.workTypes} rowKey={(r) => r.workType} empty={t.empty} />
                <DataTable caption={t.stagesTable.caption} columns={stageColumns} rows={report.stages} rowKey={(r) => r.stage} empty={t.empty} />
                <DataTable caption={t.terms.caption} columns={termColumns} rows={report.examTerms} rowKey={(r) => `${r.startsOn}:${r.name}`} empty={t.empty} />
                <section aria-labelledby="report-legend">
                  <h3 id="report-legend">{t.withheldTitle}</h3>
                  <ul>
                    <li>{t.legendSmall}</li>
                    <li>{t.legendWithheld}</li>
                    <li>{t.legendEmpty}</li>
                    <li>{t.legendMinimum.replace("{n}", String(report.minimumGroup))}</li>
                  </ul>
                </section>
              </>
            )}
          </>
        )}
      </Card>
    </PageFrame>
  );
}
