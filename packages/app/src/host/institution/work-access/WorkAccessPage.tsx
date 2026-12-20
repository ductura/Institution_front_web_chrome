"use client";

import { ActionRow, Button, Card, DataTable, FieldGrid, Notice, PageFrame, parseHrDate, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { createApi } from "../../../../../../src/client/api";

import { useHost } from "../../context";
import {
  isFiltering, nameOf, NO_FILTER, queryOf, readTrail, unreadDays, yearLabel,
  type FilterProblem, type TrailCall, type TrailEntry, type TrailFilter, type TrailRead,
} from "./contract";
import { workAccessMessages as t } from "./messages.hr";
import type { Stamp } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";


type Narrow = (next: Partial<TrailFilter>) => void;

function columns(filter: TrailFilter, narrow: Narrow, dateTime: Stamp["dateTime"]): DataTableColumn<TrailEntry>[] {
  return [
    { id: "at", header: t.when, rowHeader: true, cell: (row) => <time dateTime={row.at}>{dateTime(row.at)}</time> },
    {
      id: "who", header: t.who, cell: (row) => {
        if (row.reader === null) return t.reviewer;
        const reader = row.reader;
        return (
          <>
            <span>{nameOf(reader.name) ?? t.unnamed}</span>
            {filter.person.trim().toLowerCase() !== reader.id && (
              <> <Button type="button" tone="quiet" size="small" onClick={() => narrow({ person: reader.id })}>{t.onlyThisPerson}</Button></>
            )}
          </>
        );
      },
    },
    { id: "role", header: t.role, cell: (row) => t.roles[row.readerRole] },
    {
      id: "work", header: t.work, cell: (row) => (
        <>
          <span>{row.work.assignmentTitle ?? t.untitled}</span>
          <br /><span>{t.owner(nameOf(row.work.owner) ?? t.ownerUnnamed)}</span>
          <br /><span>{t.course(row.course.name, yearLabel(row.course.academicYear))}</span>
          <br /><span>{t.workId(row.work.documentId)}</span>
          {filter.work.trim() !== row.work.documentId && (
            <> <Button type="button" tone="quiet" size="small" onClick={() => narrow({ work: row.work.documentId })}>{t.onlyThisWork}</Button></>
          )}
        </>
      ),
    },
    { id: "surface", header: t.surface, cell: (row) => t.surfaces[row.surface] },
  ];
}

type Shown = TrailRead | { kind: "loading" };

function Filters({ draft, problems, filtering, onDraft, onApply, onReset }: {
  draft: TrailFilter; problems: readonly FilterProblem[]; filtering: boolean;
  onDraft: Narrow; onApply: (typed: { from: string; to: string }) => void; onReset: () => void;
}) {
  const fromText = useRef<HTMLInputElement>(null);
  const toText = useRef<HTMLInputElement>(null);
  const apply = () => onApply({ from: fromText.current?.value ?? "", to: toText.current?.value ?? "" });
  const problem = (which: FilterProblem) => (problems.includes(which) ? t.problems[which] : undefined);
  const enter = (event: KeyboardEvent<HTMLInputElement>) => { if (event.key === "Enter") apply(); };
  return (
    <div role="search" aria-label={t.filters}>
      <FieldGrid>
        <TextField label={t.filterWork} hint={t.filterWorkHint} value={draft.work} error={problem("work")} onKeyDown={enter} onChange={(event) => onDraft({ work: event.currentTarget.value })} />
        <TextField label={t.filterPerson} hint={t.filterPersonHint} value={draft.person} error={problem("person")} onKeyDown={enter} onChange={(event) => onDraft({ person: event.currentTarget.value })} />
        <TextField ref={fromText} type="date" label={t.filterFrom} value={draft.from} error={problem("from") ?? problem("period")} onChange={(event) => onDraft({ from: event.currentTarget.value })} />
        <TextField ref={toText} type="date" label={t.filterTo} value={draft.to} error={problem("to")} onChange={(event) => onDraft({ to: event.currentTarget.value })} />
      </FieldGrid>
      <ActionRow>
        <Button type="button" onClick={apply}>{t.apply}</Button>
        {filtering && <Button type="button" tone="secondary" onClick={onReset}>{t.reset}</Button>}
      </ActionRow>
    </div>
  );
}

function Rows({ shown, filter, pageNo, onNarrow, onPage, onRetry }: {
  shown: Shown; filter: TrailFilter; pageNo: number;
  onNarrow: Narrow; onPage: (page: number) => void; onRetry: () => void;
}) {
  const region = useRegion("hr");
  if (shown.kind === "loading") return <Card level={2} title={t.entriesTitle} busy />;
  if (shown.kind === "denied") return <Notice>{t.readErrors.denied}</Notice>;
  // Only a filter leads here, so the filters' own reset is on screen; a new read would give the same answer.
  if (shown.kind === "notFound" || shown.kind === "invalid") return <Card level={2} title={t.entriesTitle} error={t.readErrors[shown.kind]} />;
  if (shown.kind !== "ready") {
    return (
      <>
        <Card level={2} title={t.entriesTitle} error={t.readErrors[shown.kind]} />
        <ActionRow><Button type="button" tone="secondary" onClick={onRetry}>{t.retry}</Button></ActionRow>
      </>
    );
  }
  const { entries, nextPage } = shown.page;
  if (entries.length === 0) {
    if (pageNo > 1) {
      return (
        <>
          <Card level={2} title={t.pastLastTitle} center empty={t.pastLastBody} />
          <ActionRow><Button type="button" tone="secondary" onClick={() => onPage(1)}>{t.firstPage}</Button></ActionRow>
        </>
      );
    }
    return isFiltering(filter)
      ? <Card level={2} title={t.noMatchTitle} center empty={t.noMatchBody} />
      : <Card level={2} title={t.emptyTitle} center empty={t.emptyBody} />;
  }
  return (
    <Card level={2} title={t.entriesTitle}>
      <DataTable caption={t.table} columns={columns(filter, onNarrow, region.dateTime)} rows={entries} rowKey={(row) => row.id} empty="" />
      {(pageNo > 1 || nextPage !== null) && (
        <nav aria-label={t.paging}>
          <ActionRow>
            <Button type="button" tone="secondary" disabled={pageNo === 1} onClick={() => onPage(pageNo - 1)}>{t.previous}</Button>
            <span aria-current="page">{t.pageLabel(pageNo)}</span>
            <Button type="button" tone="secondary" disabled={nextPage === null} onClick={() => onPage(pageNo + 1)}>{t.next}</Button>
          </ActionRow>
        </nav>
      )}
      <p>{t.privacy}</p>
    </Card>
  );
}

function Trail({ call }: { call: () => TrailCall }) {
  const [draft, setDraft] = useState<TrailFilter>(NO_FILTER);
  const [applied, setApplied] = useState<TrailFilter>(NO_FILTER);
  const [problems, setProblems] = useState<readonly FilterProblem[]>([]);
  const [pageNo, setPageNo] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown>({ kind: "loading" });

  useEffect(() => {
    const query = queryOf(applied, pageNo);
    if (!query.ok) return; // applied filters were checked when applied
    let active = true;
    setShown({ kind: "loading" });
    void readTrail(call(), query.query).then((read) => { if (active) setShown(read); });
    return () => { active = false; };
  }, [call, applied, pageNo, attempt]);

  const use = (next: TrailFilter, typed?: { from: string; to: string }) => {
    const checked = queryOf(next, 1);
    const unread = typed === undefined ? [] : unreadDays(next, typed, parseHrDate);
    if (!checked.ok || unread.length > 0) { setProblems([...unread, ...(checked.ok ? [] : checked.problems)]); return; }
    setProblems([]);
    setDraft(next);
    setApplied(next);
    setPageNo(1);
    setAttempt((n) => n + 1);
  };
  const reset = () => use(NO_FILTER);

  return (
    <>
      <Filters draft={draft} problems={problems} filtering={isFiltering(draft) || isFiltering(applied)}
        onDraft={(next) => setDraft((now) => ({ ...now, ...next }))} onApply={(typed) => use(draft, typed)} onReset={reset} />
      <Rows shown={shown} filter={applied} pageNo={pageNo}
        onNarrow={(next) => use({ ...applied, ...next })} onPage={setPageNo} onRetry={() => setAttempt((n) => n + 1)} />
    </>
  );
}

const serverCall = (): TrailCall => {
  const api = createApi();
  return (id, input) => api(id, input);
};

/**
 * /ustanova/trag-pristupa (NF-A-TRAG-PRISTUPA-WEB): the institution administrator's audit trail of the openings of
 * works, from institution.work-access.get only, through src/client. Filters by work, person and period, and pages;
 * no text of a work, no total, no chart of visits. Anyone else gets a calm refusal and nothing is read (the server
 * refuses them too).
 */
export default function WorkAccessPage({ call = serverCall }: { call?: () => TrailCall }) {
  const { page, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={page.label} lede={role === "admin" ? t.lead : undefined}>
        {role === "admin" ? <Trail call={call} /> : <Notice>{t.denied}</Notice>}
      </PageFrame>
    </section>
  );
}
