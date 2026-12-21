"use client";

import { Button, Card, DataTable, LinkArrow, PageFrame, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useRef, useState, type FormEvent } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../../context";
import pageStyles from "../../operator-page.module.css";
import { SECURITY_KEY } from "../../paths";
import { consumptionMessages as t } from "./messages.hr";
import { BACK_TO_MEASURES } from "./path";
import { readUsage, type UsageData, type UsageRead } from "./read";
import { costMicroEur, lastMonths, MAX_INSTITUTIONS, MONTH_CHOICES, parseSlugs, requestsOf, rowsOf, seatsText, warningLines, type UsageRow } from "./view";

const number = new Intl.NumberFormat("hr-HR");
const decimal = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 });
const euro = new Intl.NumberFormat("hr-HR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monthName = new Intl.DateTimeFormat("hr-HR", { month: "long", year: "numeric", timeZone: "UTC" });
const monthText = (month: string) => monthName.format(new Date(`${month}-01T00:00:00Z`));

const refusal = { denied: t.denied, missing: t.missing, unavailable: t.unavailable } as const;

/** A cell of a row that is read: its text; the others say why not (loading, refused, missing, unavailable). */
function column(id: string, header: string, ready: (data: UsageData) => string, numeric = true): DataTableColumn<UsageRow> {
  return {
    id, header, numeric,
    cell: (row) => (row.cell.state === "ready" ? ready(row.cell.data) : row.cell.state === "loading" ? t.loading : refusal[row.cell.state]),
  };
}

const columns: DataTableColumn<UsageRow>[] = [
  { id: "institution", header: t.institution, cell: (row) => row.institution, rowHeader: true },
  { id: "month", header: t.month, cell: (row) => monthText(row.month) },
  column("seats", t.seats, seatsText, false),
  column("requests", t.requests, (data) => number.format(requestsOf(data))),
  column("refused", t.refused, (data) => number.format(data.assistant.refusedRequests)),
  column("cost", t.cost, (data) => t.euro.replace("{value}", euro.format(costMicroEur(data) / 1_000_000))),
  column("storage", t.storage, (data) =>
    data.storage.serverDatabaseBytes === null ? t.storageUnknown : t.megabytes.replace("{value}", decimal.format(data.storage.serverDatabaseBytes / 1_048_576))),
  {
    id: "note", header: t.note,
    cell: (row) => (row.cell.state !== "ready" ? "" : row.warnings.length === 0 ? t.noteOk : row.warnings.map((w) => w.text).join("; ")),
  },
];

/**
 * NF-O-POTROSNJA-WEB: "Potrošnja po ustanovi" for the operator (and the faculty's administrator, for their own
 * institution: the server answers 403/404 for another). A table by institution and month from
 * ops.institution-usage.get, through the shared client, with a warning at 80 % of the seats or at the
 * assistant's limit. Aggregates only: no person, no content of a work, no share of AI, no judgment (PRODUCT §5).
 */
export function ConsumptionPage() {
  const { base, role } = useHost();
  const [text, setText] = useState("");
  const [count, setCount] = useState<number>(6);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<{ slugs: string[]; months: string[]; reads: Map<string, UsageRead>; done: boolean } | null>(null);
  const generation = useRef(0);

  function load(slugs: string[], months: string[]) {
    const mine = ++generation.current;
    const reads = new Map<string, UsageRead>();
    setView({ slugs, months, reads, done: false });
    const pending = slugs.flatMap((slug) => months.map(async (month) => {
      const read = await readUsage(slug, month);
      if (generation.current !== mine) return;
      reads.set(`${slug}|${month}`, read);
      setView({ slugs, months, reads: new Map(reads), done: reads.size === slugs.length * months.length });
    }));
    void Promise.all(pending);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const { slugs, bad } = parseSlugs(text);
    if (bad.length > 0) return setError(t.slugsError.replace("{bad}", bad.join(", ")));
    if (slugs.length === 0) return setError(t.emptyBody);
    if (slugs.length > MAX_INSTITUTIONS) return setError(t.slugsTooMany);
    setError(null);
    load(slugs, lastMonths(new Date(), count));
  }

  const rows = view === null ? [] : rowsOf(view.slugs, view.months, view.reads);
  const settled = rows.filter((row) => row.cell.state !== "loading");
  const allRefused = view !== null && view.done && settled.length > 0 && settled.every((row) => row.cell.state === "denied");
  const allDown = view !== null && view.done && settled.length > 0 && settled.every((row) => row.cell.state === "unavailable");
  const warnings = warningLines(rows);
  const asOf = rows.flatMap((row) => (row.cell.state === "ready" ? [row.cell.data.asOf] : [])).sort().at(-1);

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-nf-o="potrosnja">
      <PageFrame title={t.title} lede={t.lead}>
        <p><a href={appHref(base, BACK_TO_MEASURES)}>{t.back}</a></p>
        <Card title={t.formTitle} level={2}>
          <form onSubmit={submit} noValidate>
            <TextField label={t.slugsLabel} hint={t.slugsHint} value={text} error={error ?? undefined} autoComplete="off" spellCheck={false}
              onChange={(event) => setText(event.target.value)} />
            <Select label={t.monthsLabel} value={String(count)} onChange={(event) => setCount(Number(event.target.value))}
              options={MONTH_CHOICES.map((n) => ({ value: String(n), label: t.months.replace("{n}", String(n)) }))} />
            <Button type="submit">{t.show}</Button>
          </form>
        </Card>
        {view === null && <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />}
        {view !== null && allRefused && (
          <>
            <Card title={t.table} level={2} error={t.deniedAll} />
            <p><a href={appHref(base, SECURITY_KEY)}>{t.keyLink}<LinkArrow /></a></p>
          </>
        )}
        {view !== null && allDown && (
          <>
            <Card title={t.table} level={2} error={t.unavailableAll} />
            <Button onClick={() => load(view.slugs, view.months)}>{t.retry}</Button>
          </>
        )}
        {view !== null && !allRefused && !allDown && (
          <>
            {warnings.length > 0 && (
              <Card title={t.warningsTitle} level={2}>
                <div role="alert">
                  <p>{t.warningsLead}</p>
                  <ul>{warnings.map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
              </Card>
            )}
            <Card title={t.table} level={2} busy={!view.done && settled.length === 0}>
              {asOf !== undefined && <p>{t.asOf}: <time dateTime={asOf}>{new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" }).format(new Date(asOf))}</time></p>}
              <DataTable caption={t.tableCaption} columns={columns} rows={rows} rowKey={(row) => row.id} empty={t.emptyBody} />
            </Card>
          </>
        )}
      </PageFrame>
    </section>
  );
}
