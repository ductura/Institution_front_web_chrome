"use client";

import { Button, Card, PageFrame, Select, TextArea } from "@ductura/ui";
import { useEffect, useState, type FormEvent } from "react";

import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { actionsHr } from "../../shared/actions/messages.hr";
import pageStyles from "../operator-page.module.css";
import { SYSTEM_HEALTH } from "../paths";
import styles from "./alarms.module.css";
import { alarmsMessages as t } from "./messages.hr";
import { acknowledgeAlarm, openIncident, readAlarms, updateIncident, type Alarm, type AlarmsData, type AlarmsState, type Incident, type IncidentState, type WriteResult } from "./read";
import { checkForm, isEmpty, journalOf, openIncidentOf, sortAlarms, sortIncidents } from "./view";

const stamp = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const when = (iso: string) => stamp.format(new Date(iso));

type Form = { mode: "open"; alarmId: string } | { mode: "update"; incident: Incident; entries: number };
const STATES: readonly IncidentState[] = ["investigating", "identified", "monitoring", "resolved"];

function statusText(result: WriteResult, done: string, again?: string): string {
  if (result.kind === "done") return result.changed || again === undefined ? done : again;
  if (result.kind === "failed" && result.why !== undefined) return actionsHr.afterUnknown[result.why];
  return t.status[result.kind];
}

function AlarmItem({ alarm, incident, busy, onAcknowledge, onOpen }: { alarm: Alarm; incident: Incident | null; busy: boolean; onAcknowledge: () => void; onOpen: () => void }) {
  return (
    <li className={styles.item} data-e2="alarm" data-alarm={alarm.alarmId}>
      <h3>{t.kinds[alarm.kind]}</h3>
      <p>{t.categories[alarm.category]}</p>
      <p className={styles.meta}>{t.alarm.raised(when(alarm.firstRaisedAt), when(alarm.lastRaisedAt), alarm.raiseCount)}</p>
      {alarm.resolvedAt !== null && <p className={styles.meta}>{t.alarm.resolvedAt(when(alarm.resolvedAt))}</p>}
      <p>{alarm.acknowledgedAt === null ? t.alarm.notAcknowledged : t.alarm.acknowledged(when(alarm.acknowledgedAt))}</p>
      {incident !== null && <p>{t.alarm.hasIncident} {t.states[incident.state]}.</p>}
      {alarm.resolvedAt === null && (
        <div className={styles.actions}>
          {alarm.acknowledgedAt === null && <Button tone="secondary" disabled={busy} onClick={onAcknowledge}>{t.alarm.acknowledge}</Button>}
          {incident === null && <Button tone="secondary" disabled={busy} onClick={onOpen}>{t.alarm.openIncident}</Button>}
        </div>
      )}
    </li>
  );
}

function IncidentForm({ form, busy, onSubmit, onCancel }: { form: Form; busy: boolean; onSubmit: (state: IncidentState, note: string, message: string) => void; onCancel: () => void }) {
  const update = form.mode === "update";
  const [state, setState] = useState<IncidentState>(update ? form.incident.state : "investigating");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState(update ? form.incident.publicMessage ?? "" : "");
  const [touched, setTouched] = useState(false);
  const problem = checkForm(note, message);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problem === null) onSubmit(state, note.trim(), message.trim());
  };
  const options = (update ? STATES : STATES.filter((s) => s !== "resolved")).map((s) => ({ value: s, label: t.states[s] }));
  return (
    <Card title={update ? t.form.updateTitle : t.form.openTitle} level={2}>
      <form className={styles.form} onSubmit={submit} noValidate data-e2="alarm-form">
        <Select label={t.form.state} options={options} value={state} onChange={(e) => setState(e.target.value as IncidentState)} />
        <TextArea label={t.form.note} hint={t.form.noteHint} value={note} onChange={(e) => setNote(e.target.value)} {...(touched && problem === "noteRequired" ? { error: t.form.noteRequired } : touched && problem === "noteTooLong" ? { error: t.form.noteTooLong } : {})} />
        <TextArea label={t.form.publicMessage} hint={t.form.publicMessageHint} value={message} onChange={(e) => setMessage(e.target.value)} {...(touched && problem === "messageTooLong" ? { error: t.form.messageTooLong } : {})} />
        <div className={styles.actions}>
          <Button type="submit" busy={busy}>{update ? t.form.submitUpdate : t.form.submitOpen}</Button>
          <Button type="button" tone="quiet" onClick={onCancel}>{t.form.cancel}</Button>
        </div>
      </form>
    </Card>
  );
}

function IncidentItem({ incident, data, busy, onUpdate }: { incident: Incident; data: AlarmsData; busy: boolean; onUpdate: () => void }) {
  const entries = journalOf(incident.incidentId, data.journal);
  const alarm = data.alarms.find((a) => a.alarmId === incident.alarmId);
  return (
    <li className={styles.item} data-e2="incident" data-incident={incident.incidentId}>
      <h3>{alarm === undefined ? t.incidents.noAlarm : t.kinds[alarm.kind]}: {t.states[incident.state]}</h3>
      <p>{incident.institutionId === null ? t.incidents.scopeAll : t.incidents.scopeOne}</p>
      <p className={styles.meta}>{t.incidents.openedAt(when(incident.openedAt))}. {t.incidents.updatedAt(when(incident.updatedAt))}.{incident.resolvedAt !== null && ` ${t.incidents.resolvedAt(when(incident.resolvedAt))}.`}</p>
      <p><strong>{t.incidents.publicMessage}:</strong> {incident.publicMessage ?? t.incidents.noPublicMessage}</p>
      <h4 className={styles.line}>{t.incidents.journal}</h4>
      {entries.length === 0 ? <p>{t.incidents.noJournal}</p> : (
        <ul className={styles.journal} aria-label={`${t.incidents.journal}: ${t.states[incident.state]}`}>
          {entries.map((e) => <li key={e.entryId}>{when(e.at)}: {t.journalKinds[e.kind]}{e.note !== null && `. ${e.note}`}</li>)}
        </ul>
      )}
      {incident.state !== "resolved" && <div className={styles.actions}><Button tone="secondary" disabled={busy} onClick={onUpdate}>{t.incidents.update}</Button></div>}
    </li>
  );
}

function Board({ data, busy, run, setForm }: { data: AlarmsData; busy: boolean; run: (job: () => Promise<WriteResult>, done: string, again?: string, closeForm?: boolean) => void; setForm: (form: Form) => void }) {
  const { open, resolved } = sortAlarms(data.alarms);
  const item = (alarm: Alarm) => (
    <AlarmItem key={alarm.alarmId} alarm={alarm} incident={openIncidentOf(alarm.alarmId, data.incidents)} busy={busy}
      onAcknowledge={() => run(() => acknowledgeAlarm(alarm.alarmId), t.status.acknowledged, t.status.alreadyAcknowledged)}
      onOpen={() => setForm({ mode: "open", alarmId: alarm.alarmId })} />
  );
  return (
    <>
      {data.truncated && <p role="status" className={styles.line}>{t.truncated}</p>}
      <Card title={t.open.title} level={2} empty={open.length === 0 ? t.open.empty : undefined}>
        {open.length > 0 ? <ul className={styles.list} aria-label={t.open.list} data-e2="alarms-open">{open.map(item)}</ul> : null}
      </Card>
      <Card title={t.incidents.title} level={2} empty={data.incidents.length === 0 ? t.incidents.empty : undefined}>
        {data.incidents.length > 0 ? (
          <ul className={styles.list} aria-label={t.incidents.list} data-e2="incidents">
            {sortIncidents(data.incidents).map((i) => <IncidentItem key={i.incidentId} incident={i} data={data} busy={busy} onUpdate={() => setForm({ mode: "update", incident: i, entries: journalOf(i.incidentId, data.journal).length })} />)}
          </ul>
        ) : null}
      </Card>
      <Card title={t.resolved.title} level={2} empty={resolved.length === 0 ? t.resolved.empty : undefined}>
        {resolved.length > 0 ? <ul className={styles.list} aria-label={t.resolved.list}>{resolved.map(item)}</ul> : null}
      </Card>
    </>
  );
}

/** NF-O-ALARMI-WEB: open alarms first, acknowledge, open an incident, notes and the message to the institutions. States: loading, empty, error with a retry, denied. */
export default function AlarmsPage() {
  const { base, role } = useHost();
  const [view, setView] = useState<AlarmsState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    void readAlarms().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);
  const retry = () => { setView({ kind: "loading" }); setAttempt((n) => n + 1); };

  /** The incident exactly as the server answered it, on screen before the list is read again. */
  const stored = (incident: Incident) => setView((current) => current.kind !== "ready" ? current : {
    kind: "ready",
    data: { ...current.data, incidents: [...current.data.incidents.filter((i) => i.incidentId !== incident.incidentId), incident] },
  });
  /** A write is shown as done only after the server confirmed it; the list is then read again. */
  const run = (job: () => Promise<WriteResult>, done: string, again?: string, closeForm = false) => {
    setBusy(true);
    setMessage(null);
    void job().then((result) => {
      setBusy(false);
      setMessage({ text: statusText(result, done, again), ok: result.kind === "done" });
      if (result.kind === "done" && result.incident !== undefined) stored(result.incident);
      if (result.kind === "done") { if (closeForm) setForm(null); setAttempt((n) => n + 1); }
    });
  };
  const submit = (state: IncidentState, note: string, publicMessage: string) => {
    if (form === null) return;
    if (form.mode === "open") run(() => openIncident({ alarmId: form.alarmId, state: state === "resolved" ? "investigating" : state, note, publicMessage }), t.status.incidentOpened, undefined, true);
    else run(() => updateIncident({ incidentId: form.incident.incidentId, state, note, publicMessage, seen: { state: form.incident.state, updatedAt: form.incident.updatedAt, entries: form.entries } }), t.status.incidentUpdated, undefined, true);
  };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="alarms">
      <PageFrame title={t.title} lede={t.lead}>
        <p className={styles.line}><a href={appHref(base, SYSTEM_HEALTH)}>{t.back}</a></p>
        {message !== null && <p role={message.ok ? "status" : "alert"} className={styles.line}>{message.text}</p>}
        {view.kind === "loading" && <Card title={t.title} level={2} busy />}
        {view.kind === "denied" && <Card title={t.title} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.title} level={2} error={t.unavailable} />
            <Button onClick={retry}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            {isEmpty(view.data) && <p role="status" className={styles.line}>{t.open.empty}</p>}
            {form !== null && <IncidentForm key={form.mode === "open" ? form.alarmId : form.incident.incidentId} form={form} busy={busy} onSubmit={submit} onCancel={() => setForm(null)} />}
            <Board data={view.data} busy={busy} run={run} setForm={setForm} />
          </>
        )}
      </PageFrame>
    </section>
  );
}
