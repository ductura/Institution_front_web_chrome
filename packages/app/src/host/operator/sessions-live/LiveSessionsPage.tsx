"use client";

import { Button, Card, DataTable, Select, PageFrame, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useHost } from "../../context";
import { liveSessionsMessages as t } from "./messages.hr";
import { createPoller, type Poller } from "./poller";
import { readLiveSessions, scopeOf, type LiveRole, type LiveSessionsData, type LiveState, type Scope } from "./read";
import styles from "./sessions-live.module.css";
import { ALL, announcement, effectiveFilter, institutionChoice, noMatchText, roleCounts, ROLES, sessionRows, visibleSessions, type Filter, type SessionRow } from "./view";

const number = new Intl.NumberFormat("hr-HR");
const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const at = (iso: string) => <time dateTime={iso}>{date.format(new Date(iso))}</time>;

const columns: DataTableColumn<SessionRow>[] = [
  { id: "number", header: t.number, cell: (row) => row.n, rowHeader: true },
  { id: "role", header: t.role, cell: (row) => t.roles[row.role] },
  { id: "institution", header: t.institution, cell: (row) => row.institution },
  { id: "issuedAt", header: t.issuedAt, cell: (row) => at(row.issuedAt) },
  { id: "lastSeenAt", header: t.lastSeenAt, cell: (row) => at(row.lastSeenAt) },
  { id: "duration", header: t.duration, cell: (row) => row.duration },
];
const institutionColumns = columns.filter((column) => column.id !== "institution");const roleOptions = [{ value: ALL, label: t.allRoles }, ...ROLES.map((role) => ({ value: role, label: t.roles[role] }))];

function Sessions({ scope, data, filter, setFilter }: { scope: Scope; data: LiveSessionsData; filter: Filter; setFilter: (next: Filter) => void }) {
  const institution = institutionChoice(scope, data, filter.institution);
  const rows = visibleSessions(data.sessions, effectiveFilter(scope, { role: filter.role, institution: institution.value }));
  return (
    <>
      <Card title={t.countsTitle} level={2}>
        <dl className={styles.counts}>
          <div><dt>{t.total}</dt><dd>{number.format(data.total)}</dd></div>
          {roleCounts(data).map((entry) => <div key={entry.role}><dt>{entry.label}</dt><dd>{number.format(entry.sessions)}</dd></div>)}
        </dl>
      </Card>
      {data.total === 0 && data.sessions.length === 0
        ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
        : (
          <Card title={t.sessionsTitle} level={2}>
            <div className={styles.filters}>
              <Select label={t.filterRole} options={roleOptions} value={filter.role}
                onChange={(event) => setFilter({ ...filter, role: event.target.value as LiveRole | typeof ALL })} />
              <Select label={t.filterInstitution} options={institution.options} value={institution.value} disabled={institution.locked}
                hint={institution.locked ? t.lockedHint : undefined}
                onChange={(event) => setFilter({ ...filter, institution: event.target.value })} />
            </div>
            <p>{t.shown.replace("{shown}", String(rows.length)).replace("{loaded}", String(data.sessions.length))}</p>
            <DataTable caption={t.table} columns={scope === "institution" ? institutionColumns : columns} rows={sessionRows(rows, data)} rowKey={(row) => row.key} empty={noMatchText(data)} />
            {data.next !== null && <p>{t.truncated.replace("{count}", String(data.sessions.length))}</p>}
          </Card>
        )}
    </>
  );
}

/**
 * WEB-OP-SESIJE-UZIVO: the live sessions for the operator (every institution, ops.sessions-live.get)
 * and the faculty's administrator (their own, institution.sessions-live.get). The page reads again
 * every 15 seconds while the tab is visible, one read at a time, and says a changed total once through
 * a polite live region. Who may read what is the server's; the page only picks the door by the role.
 */
export default function LiveSessionsPage() {
  const { role } = useHost();
  const scope = scopeOf(role);
  const [view, setView] = useState<LiveState>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const [filter, setFilter] = useState<Filter>({ role: ALL, institution: ALL });
  const poller = useRef<Poller | null>(null);
  const lastTotal = useRef<number | null>(null);

  useEffect(() => {
    const made = createPoller({
      read: () => { setBusy(true); return readLiveSessions(scope); },
      keepGoing: (result) => result.kind !== "denied",
      onResult: (result) => {
        setBusy(false);
        setView(result);
        if (result.kind !== "ready") return;
        const text = announcement(lastTotal.current, result.data.total);
        lastTotal.current = result.data.total;
        if (text !== null) setSaid(text);
      },
    });
    poller.current = made;
    made.start();
    return () => { made.stop(); poller.current = null; };
  }, [scope]);

  const refresh = () => { void poller.current?.refresh(); };

  return (
    <section className="page" data-role={role ?? undefined} data-e2="live-sessions" data-scope={scope}>
      <PageFrame title={t.title} lede={<>{t.lead}{scope === "institution" ? ` ${t.leadInstitution}` : ""}</>}>
        <div role="status" aria-live="polite" aria-atomic="true" className="visually-hidden">{said}</div>
        <div className={styles.toolbar}>
          <Button tone="secondary" onClick={refresh} busy={busy} busyLabel={t.refreshing}>{t.refresh}</Button>
          {view.kind === "ready" && <p>{t.asOf} {at(view.data.asOf)}</p>}
        </div>
        <p>{view.kind === "denied" ? t.autoRefreshStopped : t.autoRefresh}</p>
        {view.kind === "loading" && <Card title={t.countsTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.countsTitle} level={2} error={t.denied} />}
        {view.kind === "unavailable" && <Card title={t.countsTitle} level={2} error={t.unavailable} />}
        {view.kind === "ready" && <Sessions scope={scope} data={view.data} filter={filter} setFilter={setFilter} />}
      </PageFrame>
    </section>
  );
}
