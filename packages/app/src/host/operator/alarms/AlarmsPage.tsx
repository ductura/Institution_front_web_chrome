"use client";

import { Button, Card, PageFrame, Select, TextArea } from "@ductura/ui";
import { useState, type FormEvent } from "react";

import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { useActionList } from "../../shared/actions/action-list";
import { ActionResult, ConfirmAction } from "../../shared/actions/ActionResult";
import type { Refusal } from "../../shared/actions/write-outcome";
import pageStyles from "../operator-page.module.css";
import { SYSTEM_HEALTH } from "../paths";
import styles from "./alarms.module.css";
import { alarmsMessages as t } from "./messages.hr";
import { acknowledgeAlarm, openIncident, readAlarms, updateIncident, type Alarm, type AlarmsData, type Incident, type IncidentState } from "./read";
import { checkForm, isEmpty, journalOf, openIncidentOf, sortAlarms, sortIncidents } from "./view";

const stamp = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const when = (iso: string) => stamp.format(new Date(iso));

type Form = { mode: "open"; alarmId: string } | { mode: "update"; incident: Incident; entries: number };
const refused = ({ status }: Refusal) => (status === 422 ? t.status.invalid : undefined);
// An alarm has two separate actions, so each is settled under its own key.
const acknowledged = (alarmId: string) => `acknowledged:${alarmId}`;
const opened = (alarmId: string) => `opened:${alarmId}`;
const STATES: readonly IncidentState[] = ["investigating", "identified", "monitoring", "resolved"];

/** An action without a handler was already done and is left out until the list is read again. */
function AlarmItem({ alarm, incident, busy, onAcknowledge, onOpen }: { alarm: Alarm; incident: Incident | null; busy: boolean; onAcknowledge: (() => void) | undefined; onOpen: (() => void) | undefined }) {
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
          {alarm.acknowledgedAt === null && onAcknowledge !== undefined && <Button tone="secondary" disabled={busy} onClick={onAcknowledge}>{t.alarm.acknowledge}</Button>}
          {incident === null && onOpen !== undefined && <Button tone="secondary" disabled={busy} onClick={onOpen}>{t.alarm.openIncident}</Button>}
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
  // A saved incident closes the form, so its fields are locked while the save is on its way.
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problem === null) onSubmit(state, note.trim(), message.trim());
  };
  const options = (update ? STATES : STATES.filter((s) => s !== "resolved")).map((s) => ({ value: s, label: t.states[s] }));
  return (
    <Card title={update ? t.form.updateTitle : t.form.openTitle} level={2}>
      <form className={styles.form} onSubmit={submit} noValidate data-e2="alarm-form">
        <Select label={t.form.state} options={options} value={state} disabled={busy} onChange={(e) => setState(e.target.value as IncidentState)} />
        <TextArea label={t.form.note} hint={t.form.noteHint} value={note} disabled={busy} onChange={(e) => setNote(e.target.value)} {...(touched && problem === "noteRequired" ? { error: t.form.noteRequired } : touched && problem === "noteTooLong" ? { error: t.form.noteTooLong } : {})} />
        <TextArea label={t.form.publicMessage} hint={t.form.publicMessageHint} value={message} disabled={busy} onChange={(e) => setMessage(e.target.value)} {...(touched && problem === "messageTooLong" ? { error: t.form.messageTooLong } : {})} />
        <div className={styles.actions}>
          <Button type="submit" busy={busy}>{update ? t.form.submitUpdate : t.form.submitOpen}</Button>
          <Button type="button" tone="quiet" disabled={busy} onClick={onCancel}>{t.form.cancel}</Button>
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

function Board({ data, busy, isSettled, onAcknowledge, setForm }: { data: AlarmsData; busy: boolean; isSettled: (key: string) => boolean; onAcknowledge: (alarm: Alarm) => void; setForm: (form: Form) => void }) {
  const { open, resolved } = sortAlarms(data.alarms);
  const item = (alarm: Alarm) => (
    <AlarmItem key={alarm.alarmId} alarm={alarm} incident={openIncidentOf(alarm.alarmId, data.incidents)} busy={busy}
      onAcknowledge={isSettled(acknowledged(alarm.alarmId)) ? undefined : () => onAcknowledge(alarm)}
      onOpen={isSettled(opened(alarm.alarmId)) ? undefined : () => setForm({ mode: "open", alarmId: alarm.alarmId })} />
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

/** NF-O-ALARMI-WEB: open alarms first, acknowledge, open an incident, notes and the message to the institutions. States: loading, empty, error with a retry, denied.
 * What came of an action and a started note stay when the list cannot be read again. */
export default function AlarmsPage() {
  const { base, role } = useHost();
  const actions = useActionList(() => readAlarms());
  const { list, busy, refreshing, refresh } = actions;
  const [form, setForm] = useState<Form | null>(null);
  const [asking, setAsking] = useState<Alarm | null>(null);
  const [settled, setSettled] = useState<readonly string[]>([]);
  // What was already done is not offered again until the list shows it.
  const behind = refreshing || (list.kind === "ok" && list.stale);
  const isSettled = (key: string) => settled.includes(key) && behind;
  // The incidents exactly as the server answered them, on screen until the list is read again.
  const [stored, setStored] = useState<readonly Incident[]>([]);
  const withStored = (data: AlarmsData): AlarmsData => !behind || stored.length === 0 ? data
    : { ...data, incidents: [...data.incidents.filter((i) => !stored.some((s) => s.incidentId === i.incidentId)), ...stored] };

  /** The confirmation is for every operator, so it is asked for first; a refusal stays in the dialog. */
  const acknowledge = async () => {
    if (asking === null) return null;
    const { alarmId } = asking;
    const out = await actions.act(() => acknowledgeAlarm(alarmId), { done: (r) => (r.body.changed ? t.status.acknowledged : t.status.alreadyAcknowledged), refused });
    const gone = out?.kind === "refused" && out.status === 404;
    if (gone || out?.kind === "done") setSettled((keys) => [...keys, acknowledged(alarmId)]);
    // A missing alarm cannot be confirmed again, so the answer belongs beside the refreshed list.
    if (gone) { setAsking(null); return null; }
    return out;
  };
  /** The note stays in the form until the server confirmed it. */
  const save = async (write: () => ReturnType<typeof openIncident | typeof updateIncident>, done: string, settles?: string) => {
    const out = await actions.act(write, { done, refused });
    if (out?.kind !== "done") return;
    const incident = out.result.body;
    setStored((all) => [...all.filter((i) => i.incidentId !== incident.incidentId), incident]);
    if (settles !== undefined) setSettled((keys) => [...keys, settles]);
    setForm(null);
  };
  const submit = (state: IncidentState, note: string, publicMessage: string) => {
    if (form === null) return;
    if (form.mode === "open") void save(() => openIncident({ alarmId: form.alarmId, state: state === "resolved" ? "investigating" : state, note, publicMessage }), t.status.incidentOpened, opened(form.alarmId));
    else void save(() => updateIncident({ incidentId: form.incident.incidentId, state, note, publicMessage, seen: { state: form.incident.state, updatedAt: form.incident.updatedAt, entries: form.entries } }), t.status.incidentUpdated);
  };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="alarms">
      <PageFrame title={t.title} lede={t.lead}>
        <p className={styles.line}><a href={appHref(base, SYSTEM_HEALTH)}>{t.back}</a></p>
        <ActionResult actions={actions} hold={asking !== null} />
        {list.kind === "loading" && <Card title={t.title} level={2} busy />}
        {(list.kind === "denied" || list.kind === "signedOut") && <Card title={t.title} level={2} error={t.denied} />}
        {list.kind === "unavailable" && (
          <>
            <Card title={t.title} level={2} error={t.unavailable} />
            <Button onClick={() => refresh()}>{t.retry}</Button>
          </>
        )}
        {list.kind === "ok" && (
          <>
            {isEmpty(list.value) && <p role="status" className={styles.line}>{t.open.empty}</p>}
            {form !== null && <IncidentForm key={form.mode === "open" ? form.alarmId : form.incident.incidentId} form={form} busy={busy} onSubmit={submit} onCancel={() => setForm(null)} />}
            <Board data={withStored(list.value)} busy={busy} isSettled={isSettled} onAcknowledge={(alarm) => { actions.clear(); setAsking(alarm); }} setForm={setForm} />
          </>
        )}
        <ConfirmAction actions={actions} open={asking !== null} title={t.alarm.confirmTitle} confirmLabel={t.alarm.confirmConfirm} onConfirm={acknowledge} refused={refused} onClose={() => setAsking(null)}>
          {asking !== null && <p>{t.alarm.confirmBody(t.kinds[asking.kind])}</p>}
        </ConfirmAction>
      </PageFrame>
    </section>
  );
}
