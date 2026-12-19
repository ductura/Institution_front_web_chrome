"use client";

import { useTableVisit } from "../../shared/useTableVisit";
import { useReturnScroll, useReturnState } from "../../shared/return-state";
import { useAppearance } from "../../settings/display/Appearance";
import { Button, Card, DataTable, PageFrame, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { COVERAGE_ROWS } from "./data";
import { coverageMessages as t } from "./messages.hr";
import { readFacultyRequests, sendFacultyRequest, type FacultyRequest, type ListOutcome, type SendOutcome } from "./requests";
import { COVERAGES, asCoverageFilter, filterRows, summarize, type CoverageFilter, type UnitRow } from "./model";

const normalize = (value: string) => value.toLocaleLowerCase("hr").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("đ", "d");

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));

type Reads = { send?: (facultyName: string) => Promise<SendOutcome>; readRequests?: () => Promise<ListOutcome> };
type Sending = { unitId: string; name: string; state: "sending" | SendOutcome["kind"] };

/**
 * WEB-LEKTA-USTANOVA: which institutions and studies Lekta has a rule profile for, read from Lekta's own catalogue and
 * registry. WEB-LEKTA-ZAHTJEV-GUMB: "Zatraži svoj fakultet" for an institution without a profile now sends the
 * institution's name to lekta.faculty-requests.post (nothing about a person), and the waiting list is read below over
 * app-admin.lekta-faculty-requests.get; a refusal of that read is said, never shown as an empty list.
 */
export default function CoveragePage({ title = t.title, rows = COVERAGE_ROWS, send = (n) => sendFacultyRequest(n), readRequests = () => readFacultyRequests() }: { title?: string; rows?: readonly UnitRow[] } & Reads) {
  const [sending, setSending] = useState<Sending | null>(null);
  const [list, setList] = useState<ListOutcome | "loading">("loading");
  const [attempt, setAttempt] = useState(0);
  const ticket = useRef(0);
  useEffect(() => {
    const mine = ++ticket.current;
    setList("loading");
    void readRequests().then((out) => { if (mine === ticket.current) setList(out); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  const request = async (unitId: string, name: string) => {
    if (sending?.state === "sending") return;
    setSending({ unitId, name, state: "sending" });
    const out = await send(name);
    setSending({ unitId, name, state: out.kind });
    if (out.kind === "sent") setAttempt((n) => n + 1);
  };
  const [filter, setFilter] = useReturnState<CoverageFilter>("coverage.filter", "");
  const tableVisit = useTableVisit("coverage");
  const [open, setOpen] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const detail = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open !== null) {
      detail.current?.focus({ preventScroll: true });
      detail.current?.scrollIntoView?.({ block: "start" });
    }
  }, [open]);
  useReturnScroll();
  const [query, setQuery] = useReturnState("coverage.query", "");
  const pageSize = useAppearance().look === "Focus" ? 1 : 20;
  const [page, setPage] = useReturnState("coverage.page", 0);
  const term = normalize(query.trim());
  const matches = filterRows(rows, filter).filter((row) => normalize(row.name + " " + row.university).includes(term));
  const pages = Math.ceil(matches.length / pageSize);
  const index = Math.min(page, Math.max(0, pages - 1));
  const go = (next: number) => { setOpen(null); setPage(next); };
  const opened = matches.find((r) => r.unitId === open) ?? null;
  const summary = summarize(rows);

  const columns: DataTableColumn<UnitRow>[] = [
    { id: "unit", sortValue: (r) => r.name, header: t.colUnit, cell: (r) => r.name, rowHeader: true },
    { id: "university", sortValue: (r) => r.university, header: t.colUniversity, cell: (r) => r.university },
    { id: "status", sortValue: (r) => t.status[r.status], header: t.colStatus, cell: (r) => t.status[r.status] },
    { id: "studies", sortValue: (r) => r.coveredStudies, header: t.colStudies, cell: (r) => fill(t.studiesCount, { covered: r.coveredStudies, total: r.studies.length }) },
    {
      id: "action", header: t.colAction,
      cell: (r) => r.status === "none"
        ? <Button tone="secondary" disabled={sending?.state === "sending"} aria-label={fill(t.requestFor, { name: r.name })} onClick={() => void request(r.unitId, r.name)}>{t.request}</Button>
        : (
          <Button tone="secondary" aria-expanded={open === r.unitId} aria-label={fill(open === r.unitId ? t.hide : t.showFor, { name: r.name })} onClick={(event) => {
            trigger.current = event.currentTarget;
            setOpen(open === r.unitId ? null : r.unitId);
          }}>
            {open === r.unitId ? t.hide : t.show}
          </Button>
        ),
    },
  ];

  return (
    <PageFrame align="start" title={title} lede={t.lead}>
      <Card level={2} title={t.summaryCaption}>
        <p>{fill(t.summary, { covered: summary.covered, total: summary.total, verified: summary.verifiedStudies })}</p>
        <TextField name="institution" label={t.search} value={query} onChange={(e) => { setQuery(e.target.value); go(0); }} />
        <Select
          label={t.filterLabel} name="coverage" value={filter} placeholder={t.filterAll}
          onChange={(e) => { setFilter(asCoverageFilter(e.target.value)); go(0); }}
          options={COVERAGES.map((c) => ({ value: c, label: t.status[c] }))}
        />
        <p role="status">{fill(t.results, { total: matches.length })}</p>
        {pages > 1 && (
          <nav className="acts" aria-label={t.pagination}>
            <Button tone="secondary" disabled={index === 0} onClick={() => go(index - 1)}>{t.previous}</Button>
            <span aria-live="polite">{fill(t.page, { current: index + 1, pages })}</span>
            <Button tone="secondary" disabled={index + 1 === pages} onClick={() => go(index + 1)}>{t.next}</Button>
          </nav>
        )}
        <DataTable {...tableVisit} columnPicker={{ scope: "coverage", optional: ["university", "studies"] }}
          caption={t.tableCaption} columns={columns} summaryColumn="status" rows={matches} range={{ start: index * pageSize, end: (index + 1) * pageSize }} rowKey={(r) => r.unitId} empty={t.empty} />
        {matches.some((r) => r.status === "none") && <p role="note">{t.requestHint}</p>}
        {sending !== null && (
          <p role="status">
            {sending.state === "sending" ? fill(t.requestSending, { name: sending.name })
              : sending.state === "sent" ? fill(t.requestSent, { name: sending.name })
              : sending.state === "invalid" ? t.requestInvalid
              : sending.state === "tooMany" ? t.requestTooMany
              : t.requestUnavailable}
          </p>
        )}
      </Card>
      {opened !== null && (
        <div ref={detail} tabIndex={-1} role="region" aria-label={fill(t.detailHeading, { name: opened.name })}>
          <Card level={2} title={fill(t.detailHeading, { name: opened.name })}>
            <Button tone="secondary" onClick={() => {
              setOpen(null);
              trigger.current?.focus();
            }}>{t.back}</Button>
            <DataTable
              caption={fill(t.detailCaption, { name: opened.name })}
              columns={[
                { id: "study", header: t.colStudy, cell: (s) => s.name, rowHeader: true },
                { id: "status", header: t.colStudyStatus, cell: (s) => (s.status === "none" ? t.studyNone : t.status[s.status]) },
              ]}
              rows={opened.studies} rowKey={(s) => s.name} empty={t.noStudies}
            />
          </Card>
        </div>
      )}
      <Card level={2} title={t.requestsTitle}>
        {list === "loading" && <p role="status">{t.requestsLoading}</p>}
        {list !== "loading" && list.kind === "denied" && <p role="note">{t.requestsDenied}</p>}
        {list !== "loading" && list.kind === "signedOut" && <p role="alert">{t.requestsUnavailable}</p>}
        {list !== "loading" && list.kind === "unavailable" && (
          <>
            <p role="alert">{t.requestsUnavailable}</p>
            <Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>
          </>
        )}
        {list !== "loading" && list.kind === "ready" && (
          <>
            <p>{t.requestsLead}</p>
            <DataTable
              caption={t.requestsCaption}
              columns={[
                { id: "faculty", header: t.colUnit, cell: (q: FacultyRequest) => q.facultyName, rowHeader: true },
                { id: "study", header: t.colRequestedStudy, cell: (q: FacultyRequest) => q.studyName ?? t.allStudies },
                { id: "count", header: t.colCount, cell: (q: FacultyRequest) => String(q.requestCount) },
                { id: "first", header: t.colFirst, cell: (q: FacultyRequest) => q.firstRequestedOn },
                { id: "last", header: t.colLast, cell: (q: FacultyRequest) => q.lastRequestedOn },
              ]}
              rows={list.requests} rowKey={(q) => `${q.facultyName}\u0000${q.studyName ?? ""}`} empty={t.requestsEmpty}
            />
          </>
        )}
      </Card>
    </PageFrame>
  );
}
