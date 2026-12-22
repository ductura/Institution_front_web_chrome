"use client";

import { Button, Card, Dialog, Notice, PageFrame, Select, TextArea } from "@ductura/ui";
import { useState, type FormEvent } from "react";

import { appHref } from "@/components/index";

import { useHost } from "../../context";
import { Outcome, type Said } from "../../shared/outcome/Outcome";
import { useKeptRead } from "../../shared/outcome/use-kept-read";
import pageStyles from "../operator-page.module.css";
import { SYSTEM_HEALTH } from "../paths";
import styles from "./alarms.module.css";
import { alarmsMessages as t } from "./messages.hr";
import { acknowledgeAlarm, openIncident, readAlarms, updateIncident, type Alarm, type AlarmsData, type Incident, type IncidentState, type WriteResult } from "./read";
import { checkForm, isEmpty, journalOf, openIncidentOf, sortAlarms, sortIncidents } from "./view";

const stamp = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Zagreb" });
const when = (iso: string) => stamp.format(new Date(iso));

type Form = { mode: "open"; alarmId: string } | { mode: "update"; incident: Incident };
const load = () => readAlarms();
// An alarm has two separate actions, so each is settled under its own key.
const acknowledged = (alarmId: string) => `acknowledged:${alarmId}`;
const opened = (alarmId: string) => `opened:${alarmId}`;
const STATES: readonly IncidentState[] = ["investigating", "identified", "monitoring", "resolved"];

function statusText(result: WriteResult, done: string, again?: string): string {
  if (result.kind === "done") return result.changed || again === undefined ? done : again;
  return t.status[result.kind];
}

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
            {sortIncidents(data.incidents).map((i) => <IncidentItem key={i.incidentId} incident={i} data={data} busy={busy} onUpdate={() => setForm({ mode: "update", incident: i })} />)}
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
  const { read: view, rereadFailed, reload, settle, isSettled } = useKeptRead(load);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [asking, setAsking] = useState<Alarm | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  /** A write is shown as done only after the server confirmed it; the list is then read again. */
  const run = (job: () => Promise<WriteResult>, done: string, settles?: string) => {
    setBusy(true);
    setSaid(null);
    setUnconfirmed(false);
    void job().then((result) => {
      setBusy(false);
      setSaid({ text: statusText(result, done), bad: result.kind !== "done" });
      setUnconfirmed(result.kind === "failed");
      if (result.kind === "done") { setForm(null); if (settles !== undefined) settle(settles); reload(); }
    });
  };
  const ask = (alarm: Alarm) => { setSaid(null); setUnconfirmed(false); setProblem(null); setAsking(alarm); };
  /** The confirmation is for every operator, so it is asked for first; a refusal stays in the dialog. */
  const acknowledge = (alarm: Alarm) => {
    setBusy(true);
    setProblem(null);
    void acknowledgeAlarm(alarm.alarmId).then((result) => {
      setBusy(false);
      const text = statusText(result, t.status.acknowledged, t.status.alreadyAcknowledged);
      if (result.kind !== "done") { setProblem(text); setUnconfirmed(result.kind === "failed"); return; }
      setUnconfirmed(false);
      setAsking(null);
      setSaid({ text });
      settle(acknowledged(alarm.alarmId));
      reload();
    });
  };
  const closeAsk = () => { setAsking(null); if (unconfirmed) { setUnconfirmed(false); reload(); } };
  const submit = (state: IncidentState, note: string, publicMessage: string) => {
    if (form === null) return;
    if (form.mode === "open") run(() => openIncident({ alarmId: form.alarmId, state: state === "resolved" ? "investigating" : state, note, publicMessage }), t.status.incidentOpened, opened(form.alarmId));
    else run(() => updateIncident({ incidentId: form.incident.incidentId, state, note, publicMessage }), t.status.incidentUpdated);
  };

  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="alarms">
      <PageFrame title={t.title} lede={t.lead}>
        <p className={styles.line}><a href={appHref(base, SYSTEM_HEALTH)}>{t.back}</a></p>
        <Outcome said={said} className={styles.line} />
        {rereadFailed && <Notice tone="warn">{t.rereadFailed}</Notice>}
        {(rereadFailed || (unconfirmed && asking === null)) && <div className={styles.actions}><Button tone="secondary" onClick={() => { setUnconfirmed(false); reload(); }}>{t.refresh}</Button></div>}
        {view.kind === "loading" && <Card title={t.title} level={2} busy />}
        {view.kind === "denied" && <Card title={t.title} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.title} level={2} error={t.unavailable} />
            <Button onClick={reload}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && (
          <>
            {isEmpty(view.data) && <p role="status" className={styles.line}>{t.open.empty}</p>}
            {form !== null && <IncidentForm key={form.mode === "open" ? form.alarmId : form.incident.incidentId} form={form} busy={busy} onSubmit={submit} onCancel={() => setForm(null)} />}
            <Board data={view.data} busy={busy} isSettled={isSettled} onAcknowledge={ask} setForm={setForm} />
          </>
        )}
        <Dialog
          open={asking !== null} title={t.alarm.confirmTitle} onClose={closeAsk} dismissible={!busy} error={problem ?? undefined}
          actions={<>
            <Button tone="quiet" disabled={busy} onClick={closeAsk}>{t.alarm.confirmCancel}</Button>
            <Button busy={busy} onClick={() => { if (asking !== null) acknowledge(asking); }}>{t.alarm.confirmConfirm}</Button>
          </>}
        >
          {asking !== null && <p>{t.alarm.confirmBody(t.kinds[asking.kind])}</p>}
        </Dialog>
      </PageFrame>
    </section>
  );
}
