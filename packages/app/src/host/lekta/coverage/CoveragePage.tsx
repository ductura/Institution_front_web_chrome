"use client";

import { Button, Card, DataTable, PageFrame, Select, type DataTableColumn } from "@ductura/ui";
import { useState } from "react";

import { COVERAGE_ROWS } from "./data";
import { coverageMessages as t } from "./messages.hr";
import { COVERAGES, asCoverageFilter, filterRows, summarize, type CoverageFilter, type UnitRow } from "./model";

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));

/**
 * WEB-LEKTA-USTANOVA: which institutions and studies Lekta has a rule profile for, read from Lekta's own catalogue and
 * registry (no request, nothing about a person). "Zatraži svoj fakultet" for an institution without a profile is shown as
 * what it is today: unavailable, because the server has no route to record it; nothing is stored or sent.
 */
export default function CoveragePage({ title = t.title, rows = COVERAGE_ROWS }: { title?: string; rows?: readonly UnitRow[] }) {
  const [filter, setFilter] = useState<CoverageFilter>("");
  const [open, setOpen] = useState<string | null>(null);
  const shown = filterRows(rows, filter);
  const opened = rows.find((r) => r.unitId === open) ?? null;
  const summary = summarize(rows);

  const columns: DataTableColumn<UnitRow>[] = [
    { id: "unit", header: t.colUnit, cell: (r) => r.name, rowHeader: true },
    { id: "university", header: t.colUniversity, cell: (r) => r.university },
    { id: "status", header: t.colStatus, cell: (r) => t.status[r.status] },
    { id: "studies", header: t.colStudies, cell: (r) => fill(t.studiesCount, { covered: r.coveredStudies, total: r.studies.length }) },
    {
      id: "action", header: t.colAction,
      cell: (r) => r.status === "none"
        ? <Button tone="secondary" disabled aria-label={fill(t.requestFor, { name: r.name })}>{t.request}</Button>
        : (
          <Button tone="secondary" aria-expanded={open === r.unitId} aria-label={fill(open === r.unitId ? t.hide : t.showFor, { name: r.name })} onClick={() => setOpen(open === r.unitId ? null : r.unitId)}>
            {open === r.unitId ? t.hide : t.show}
          </Button>
        ),
    },
  ];

  return (
    <PageFrame title={title} lede={t.lead}>
      <Card level={2} title={t.summaryCaption}>
        <p>{fill(t.summary, { covered: summary.covered, total: summary.total, verified: summary.verifiedProfiles })}</p>
        <Select
          label={t.filterLabel} name="coverage" value={filter} placeholder={t.filterAll}
          onChange={(e) => { setFilter(asCoverageFilter(e.target.value)); setOpen(null); }}
          options={COVERAGES.map((c) => ({ value: c, label: t.status[c] }))}
        />
        <DataTable caption={t.tableCaption} columns={columns} rows={shown} rowKey={(r) => r.unitId} empty={t.empty} />
        {shown.some((r) => r.status === "none") && (
          <p role="note">{t.requestUnavailable} {t.requestHint}</p>
        )}
      </Card>
      {opened !== null && (
        <Card level={2} title={fill(t.detailHeading, { name: opened.name })}>
          <DataTable
            caption={fill(t.detailCaption, { name: opened.name })}
            columns={[
              { id: "study", header: t.colStudy, cell: (s) => s.name, rowHeader: true },
              { id: "status", header: t.colStudyStatus, cell: (s) => (s.status === "none" ? t.studyNone : t.status[s.status]) },
            ]}
            rows={opened.studies} rowKey={(s) => s.name} empty={t.noStudies}
          />
        </Card>
      )}
    </PageFrame>
  );
}
