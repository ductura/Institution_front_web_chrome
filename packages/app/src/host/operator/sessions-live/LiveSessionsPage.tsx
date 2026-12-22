"use client";

import { Button, Card, DataTable, LinkArrow, PageFrame, SegmentedControl, Select, StatTile, type DataTableColumn } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import { SECURITY_KEY } from "../paths";
import { liveSessionsMessages as t } from "./messages.hr";
import { createPoller, type Poller } from "./poller";
import { readLiveSessions, scopeOf, type LiveRole, type LiveSessionsData, type LiveState, type Scope } from "./read";
import styles from "./sessions-live.module.css";
import { ALL, announcement, effectiveFilter, institutionChoice, noMatchText, roleBars, roleChoices, sessionRows, sessionTiles, visibleSessions, type Filter, type SessionRow } from "./view";

const number = new Intl.NumberFormat("hr-HR");
const date = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const clock = new Intl.DateTimeFormat("hr-HR", { timeStyle: "medium", timeZone: "Europe/Zagreb" });
const at = (iso: string) => <time dateTime={iso}>{date.format(new Date(iso))}</time>;

const columns: DataTableColumn<SessionRow>[] = [
  { id: "number", header: t.number, cell: (row) => row.n, rowHeader: true },
  { id: "role", header: t.role, cell: (row) => t.roles[row.role] },
  { id: "institution", header: t.institution, cell: (row) => row.institution },
  { id: "issuedAt", header: t.issuedAt, cell: (row) => at(row.issuedAt) },
  { id: "lastSeenAt", header: t.lastSeenAt, cell: (row) => at(row.lastSeenAt) },
  { id: "duration", header: t.duration, cell: (row) => row.duration },
];
const institutionColumns = columns.filter((column) => column.id !== "institution");

/**
 * Sessions by role as level bars: six roles with long names read best side by side on every width,
 * a phone included. Each row says its name and number in text; the bar only repeats the number.
 */
function RoleBars({ data }: { data: LiveSessionsData }) {
  const bars = roleBars(data);
  const top = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <Card title={t.barsTitle} level={2}>
      <ul className={styles.bars}>
        {bars.map((bar) => (
          <li key={bar.id} className={styles.bar}>
            <span className={styles.barName}>{bar.label}</span>
            <span className={styles.track} aria-hidden="true">
              {bar.value > 0 && <span className={styles.fill} data-role={bar.id} style={{ inlineSize: `${(bar.value / top) * 100}%` }} />}
            </span>
            <span className={styles.barValue}>{number.format(bar.value)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Sessions({ scope, data, filter, setFilter }: { scope: Scope; data: LiveSessionsData; filter: Filter; setFilter: (next: Filter) => void }) {
  const institution = institutionChoice(scope, data, filter.institution);
  const rows = visibleSessions(data.sessions, effectiveFilter(scope, { role: filter.role, institution: institution.value }));
  return (
    <>
      <div className={pageStyles.tiles}>
        {sessionTiles(scope, data).map((tile) => <StatTile key={tile.id} level={2} title={tile.title} value={number.format(tile.value)} detail={tile.detail} />)}
      </div>
      <RoleBars data={data} />
      {data.total === 0 && data.sessions.length === 0
        ? <Card title={t.emptyTitle} level={2} center empty={t.emptyBody} />
        : (
          <Card title={t.sessionsTitle} level={2}>
            <div className={styles.filters}>
              <div className={styles.capsule}>
                <SegmentedControl slide label={t.filterRole} options={roleChoices(data, filter.role)} value={filter.role}
                  onChange={(value) => setFilter({ ...filter, role: value as LiveRole | typeof ALL })} />
              </div>
              {!institution.locked && (
                <Select label={t.filterInstitution} options={institution.options} value={institution.value}
                  onChange={(event) => setFilter({ ...filter, institution: event.target.value })} />
              )}
            </div>
            <p className={styles.muted}>{t.shown.replace("{shown}", String(rows.length)).replace("{loaded}", String(data.sessions.length))}</p>
            <DataTable caption={t.table} columns={scope === "institution" ? institutionColumns : columns} rows={sessionRows(rows, data)} rowKey={(row) => row.key} empty={noMatchText(data)} />
            {data.next !== null && <p className={styles.muted}>{t.truncated.replace("{count}", String(data.sessions.length))}</p>}
          </Card>
        )}
    </>
  );
}

/**
 * WEB-OP-SESIJE-UZIVO, OP-EKRAN-SESIJE: the live sessions for the operator (every institution,
 * ops.sessions-live.get) and the faculty's administrator (their own, institution.sessions-live.get).
 * The page reads again every 15 seconds while the tab is visible, one read at a time, and says a
 * changed total once through a polite live region. Who may read what is the server's; the page only
 * picks the door by the role.
 */
export default function LiveSessionsPage() {
  const { base, role, accounts } = useHost();
  const scope = scopeOf(role, accounts);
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
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="live-sessions" data-scope={scope}>
      <PageFrame title={t.title} lede={<>{t.lead}{scope === "institution" ? ` ${t.leadInstitution}` : ""}</>}>
        <div role="status" aria-live="polite" aria-atomic="true" className="visually-hidden">{said}</div>
        {view.kind === "loading" && <Card title={t.countsTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.countsTitle} level={2} error={scope === "institution" ? t.deniedInstitution : t.denied} />}
        {view.kind === "denied" && scope === "all" && <p><a href={appHref(base, SECURITY_KEY)}>{t.keyLink}<LinkArrow /></a></p>}
        {view.kind === "unavailable" && <Card title={t.countsTitle} level={2} error={t.unavailable} />}
        {view.kind === "ready" && <Sessions scope={scope} data={view.data} filter={filter} setFilter={setFilter} />}
        <div className={styles.actions}>
          <Button tone="secondary" onClick={refresh} busy={busy} busyLabel={t.refreshing}>{t.refresh}</Button>
          <p className={styles.muted}>
            {view.kind === "ready" && <>{t.asOf} <time dateTime={view.data.asOf}>{clock.format(new Date(view.data.asOf))}</time>. </>}
            {view.kind === "denied" ? t.autoRefreshStopped : t.autoRefresh}
          </p>
        </div>
      </PageFrame>
    </section>
  );
}
