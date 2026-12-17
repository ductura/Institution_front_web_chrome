"use client";

import { ActionRow, Button, Card, DataTable, Dialog, Notice, PageFrame, StatusMark, TextField, type DataTableColumn } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { useHost } from "../../context";
import pageStyles from "../operator-page.module.css";
import { infrastructurePermissionMessages as t, withUser } from "./messages.hr";
import { serverPermissionSource, type ChangeKind, type PermissionSource, type PermissionState } from "./read";
import { answerText, checkUserId, eventRows, grantRows, type EventRow, type GrantRow } from "./view";

const eventColumns: DataTableColumn<EventRow>[] = [
  { id: "at", header: t.columns.at, cell: (row) => row.at, rowHeader: true },
  { id: "event", header: t.columns.event, cell: (row) => row.event },
  { id: "user", header: t.columns.user, cell: (row) => row.userId },
  { id: "institution", header: t.columns.institution, cell: (row) => row.institution },
  { id: "operator", header: t.columns.operator, cell: (row) => row.operator },
];

type Asked = { change: ChangeKind; userId: string };

/**
 * OPER-INFRA-DODJELA (Daniel 10. 12.): the platform's operator grants and revokes the permission "infrastruktura"
 * (a permission, not a role). States: loading, refused, unavailable with a retry, the grants and the log. Every change
 * waits for the confirmation in a dialog, then for the server; only a change the server confirmed is shown as done,
 * and the list is read again after every answer, so what is shown is what the server keeps.
 */
export default function InfrastructurePermissionPage({ source = serverPermissionSource }: { source?: PermissionSource }) {
  const { role } = useHost();
  const [view, setView] = useState<PermissionState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | undefined>(undefined);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | undefined>(undefined);
  const [stale, setStale] = useState(false);

  // Every read and every change takes the next turn; an answer counts only while its turn is the newest, so a read
  // that a later change overtook never shows an old list.
  const turn = useRef(0);

  useEffect(() => {
    let active = true;
    const mine = ++turn.current;
    const current = () => active && turn.current === mine;
    void source.read().then((result) => { if (current()) setView(result); }, () => { if (current()) setView({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [source, attempt]);

  // After an answer the list is read again in place; a failed re-read keeps what is shown and says it may be old.
  const reread = useCallback(() => {
    const mine = ++turn.current;
    void source.read().then(
      (result) => {
        if (turn.current !== mine) return;
        if (result.kind === "ready") { setView(result); setStale(false); } else setStale(true);
      },
      () => { if (turn.current === mine) setStale(true); },
    );
  }, [source]);

  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };
  const ask = (change: ChangeKind, userId: string) => { setAsked({ change, userId }); setSaveError(undefined); setDone(undefined); };
  const askGrant = () => {
    const userId = checkUserId(draft);
    if (userId === null) { setDraftError(t.invalidUser); return; }
    setDraftError(undefined);
    ask("grant", userId);
  };
  const close = () => { if (!saving) { setAsked(null); setSaveError(undefined); } };
  const confirm = async () => {
    if (asked === null || saving) return;
    // A read still on its way began before this change: its answer is old now.
    turn.current += 1;
    setSaving(true);
    setSaveError(undefined);
    const send = asked.change === "grant" ? source.grant : source.revoke;
    const answer = await send(asked.userId).catch(() => ({ kind: "unconfirmed" as const }));
    setSaving(false);
    const said = answerText(answer);
    if (said.tone === "done") {
      setAsked(null);
      setDone(said.text);
      if (asked.change === "grant") setDraft("");
    } else {
      setSaveError(said.text);
    }
    reread();
  };

  const grantColumns: DataTableColumn<GrantRow>[] = [
    { id: "user", header: t.columns.user, cell: (row) => row.userId, rowHeader: true },
    { id: "institution", header: t.columns.institution, cell: (row) => row.institution },
    { id: "grantedAt", header: t.columns.grantedAt, cell: (row) => row.grantedAt },
    { id: "inForce", header: t.columns.inForce, cell: (row) => <><StatusMark status={row.inForce ? "ok" : "down"} /> {row.state}</> },
    {
      id: "action", header: t.columns.action,
      cell: (row) => <Button tone="secondary" onClick={() => ask("revoke", row.userId)} data-e2="infra-permission-revoke">{t.actions.revoke}</Button>,
    },
  ];

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-infra-permission">
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.grantsTitle} level={2} busy />}
        {view.kind === "forbidden" && <Card title={t.grantsTitle} level={2} error={t.forbidden} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.grantsTitle} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            <div role="status" aria-live="polite">{done !== undefined && <Notice>{done}</Notice>}</div>
            {stale && (
              <>
                <Notice tone="warn">{t.stale}</Notice>
                <Button onClick={reread}>{t.reread}</Button>
              </>
            )}
            <Card title={t.grantTitle} level={2}>
              <p>{t.grantLead}</p>
              <TextField label={t.userLabel} hint={t.userHint} error={draftError} value={draft} autoComplete="off" spellCheck={false}
                onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") askGrant(); }}
                data-e2="infra-permission-user" />
              <ActionRow>
                <Button tone="primary" onClick={askGrant} data-e2="infra-permission-grant">{t.actions.grant}</Button>
              </ActionRow>
            </Card>
            <Card title={t.grantsTitle} level={2}>
              <DataTable caption={t.grantsTable} columns={grantColumns} rows={grantRows(view.data.grants)} rowKey={(row) => row.id} empty={t.grantsEmpty} />
            </Card>
            <Card title={t.eventsTitle} level={2}>
              <DataTable caption={t.eventsTable} columns={eventColumns} rows={eventRows(view.data.events)} rowKey={(row) => row.id} empty={t.eventsEmpty} />
            </Card>
            {view.data.truncated && <Notice tone="warn">{t.truncated}</Notice>}
          </>
        )}
      </PageFrame>
      {asked !== null && (
        <Dialog open title={asked.change === "grant" ? t.dialog.grantTitle : t.dialog.revokeTitle} onClose={close} dismissible={!saving} error={saveError}
          actions={(
            <>
              <Button tone="quiet" onClick={close} disabled={saving}>{t.dialog.cancel}</Button>
              <Button tone="primary" onClick={() => { void confirm(); }} busy={saving} busyLabel={t.dialog.saving} data-e2="infra-permission-confirm">
                {asked.change === "grant" ? t.actions.grant : t.actions.revoke}
              </Button>
            </>
          )}>
          <p>{withUser(t.dialog.account, asked.userId)}</p>
          <p>{asked.change === "grant" ? t.dialog.grantBody : t.dialog.revokeBody}</p>
          <p>{t.dialog.log}</p>
        </Dialog>
      )}
    </section>
  );
}
