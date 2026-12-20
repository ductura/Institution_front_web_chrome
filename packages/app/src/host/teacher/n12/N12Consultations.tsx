"use client";

import { Button, CalmRow, CalmRows, Card, Dialog, PageFrame, PageState, Select, TaskCardLink, TextArea, TextField } from "@ductura/ui";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";

import { OglScope } from "@/components/editor/ogl-dialog/parts";

import { pageSlotsCall } from "../../../../../../src/client/consultation-slots";
import {
  addConsultationNote, readConsultations, readConsultationVersions, saveConsultation,
  type ConsultationRecord, type VersionsPage,
} from "../../../../../../src/client/consultation-records";
import { ConsultSlots } from "../../editor/work/consult/ConsultSlots";
import { todayLine } from "../../student/home/format";
import stack from "../work/card-stack.module.css";
import { TeacherToastRegion, useTeacherToasts } from "../toast";
import { n12Messages as t } from "./messages.hr";
import { checkAddition, checkForm, dayHr, momentHr, recordTitle, revisionLabel, sortRecords, todayIso, versionOptions } from "./model";
import styles from "./n12.module.css";

/** The prototype writes dates as "3. 11. 2026." (day. month. year.). */
const dateHr = (heldOn: string) => {
  const [year, month, day] = heldOn.split("-").map(Number);
  return `${day}. ${month}. ${year}.`;
};

/**
 * N-12 "Konzultacije" (WEB-2161): list, new record and one record with additions, all inside the work.
 * Records are never deleted or edited; only the mentor adds, the student sees the same (D-47).
 * Success is shown only after the server confirms (B-6).
 */
export function N12Consultations({ documentId, workHref, appPath, inDialog }: {
  documentId: string; workHref: string; appPath: string;
  /** ED-OGL-18-ZAPISNICI: shown in an ogledni-style window over the work; the page route stays as the fallback. */
  inDialog?: { onClose: () => void };
}) {
  const router = useRouter();
  const search = useSearchParams();
  const toasts = useTeacherToasts();
  // In the window the list, a new record and one record are local state, so the work's own URL stays as it is.
  const [shown, setShown] = useState<{ isNew: boolean; recordId: string | null }>({ isNew: false, recordId: null });
  const recordId = inDialog ? shown.recordId : search.get("zapis");
  const isNew = inDialog ? shown.isNew : search.has("novi");
  const recordHref = (id: string) => `${appPath}?zapis=${encodeURIComponent(id)}`;
  const openRecord = (id: string, replace = false) => {
    if (inDialog) return setShown({ isNew: false, recordId: id });
    if (replace) router.replace(recordHref(id)); else router.push(recordHref(id));
  };
  const [records, setRecords] = useState<ConsultationRecord[] | null | undefined>();
  const [attempt, setAttempt] = useState(0);
  // DIZ-MIRNO-KONZULTACIJE: the calm header with today's date, set after mount so the server page and the first paint agree.
  const [today, setToday] = useState("");
  useEffect(() => { setToday(todayLine(Date.now())); }, []);

  useEffect(() => {
    let live = true;
    void readConsultations(documentId).then((list) => { if (live) setRecords(list); });
    return () => { live = false; };
  }, [documentId, attempt]);

  const record = records?.find(({ id }) => id === recordId);
  const toList = () => inDialog ? setShown({ isNew: false, recordId: null }) : router.push(appPath);
  const toNew = () => inDialog ? setShown({ isNew: true, recordId: null }) : router.push(`${appPath}?novi=1`);
  const frame = (title: string, body: ReactNode) => inDialog ? (
    <Dialog open sheet wide title={title} onClose={inDialog.onClose}>
      <OglScope />
      <div className={styles.window}>{body}</div>
      <TeacherToastRegion toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </Dialog>
  ) : (
    <PageFrame title={title} lede={title === t.title ? today : undefined} align="start" back={{ href: workHref, label: t.backToWork }}>
      {body}
      <TeacherToastRegion toasts={toasts.toasts} onDismiss={toasts.dismiss} />
    </PageFrame>
  );

  if (records === undefined) return frame(t.title, <PageState kind="loading" label={t.loading} />);
  if (records === null) {
    return frame(t.title, (
      <PageState kind="error" text={t.readError} retryLabel={t.retry}
        onRetry={() => { setRecords(undefined); setAttempt((n) => n + 1); }} />
    ));
  }
  if (isNew) {
    return frame(t.new, (
      <NewRecord documentId={documentId} toasts={toasts} onCancel={toList} onSaved={(saved) => {
        setRecords((current) => [...(current ?? []), saved]);
        toasts.show(t.recordSaved);
        openRecord(saved.id, true);
      }} />
    ));
  }
  if (recordId !== null) {
    if (record === undefined) {
      return frame(t.title, (
        <PageState kind="empty" text={t.missingRecord} action={<Button tone="secondary" onClick={toList}>{t.allRecords}</Button>} />
      ));
    }
    return frame(recordTitle(dateHr(record.heldOn)), (
      <RecordView key={record.id} documentId={documentId} record={record} toasts={toasts} onList={toList}
        onAdded={(addition) => setRecords((current) => current?.map((item) => item.id === record.id
          ? { ...item, additions: [...item.additions, addition] } : item))} />
    ));
  }
  // WEB-NF6-KONZ (MK-2, MK-3): the mentor answers, declines or cancels the student's slots above the records.
  const slots = <ConsultSlots documentId={documentId} role="teacher" call={pageSlotsCall} heading="h2" />;
  if (records.length === 0) {
    return frame(t.title, (
      <>
        {slots}
        <PageState kind="empty" text={t.empty} action={<Button onClick={toNew}>{t.new}</Button>} />
      </>
    ));
  }
  return frame(t.title, (
    <>
      {slots}
      <CalmRows label={t.list}>
        {sortRecords(records).map((item) => (
          <RecordCard key={item.id} record={item} href={`${workHref}/konzultacije?zapis=${encodeURIComponent(item.id)}`}
            onOpen={inDialog ? () => openRecord(item.id) : undefined} />
        ))}
      </CalmRows>
      <p className="meta">{t.listNote}</p>
      <div className={styles.acts}><Button onClick={toNew}>{t.new}</Button></div>
    </>
  ));
}

/**
 * DIZ-MIRNO-KONZULTACIJE: one record as a calm row: its date as the title, the topic and the version of the work
 * on the line under it, and the record as its one link. No filters and no highlighted surface: every record is
 * a past consultation, so there is no real group and no one most important record.
 */
function RecordCard({ record, href, onOpen }: { record: ConsultationRecord; href: string; onOpen?: () => void }) {
  const title = recordTitle(dateHr(record.heldOn));
  return (
    <CalmRow title={title}
      meta={<>
        <span>{`${t.topic}: ${record.topic}`}</span>
        <span>{revisionLabel(record.revision)}</span>
      </>}
      actions={onOpen
        ? <Button tone="secondary" onClick={onOpen} aria-label={t.openFor(title)}>{t.open}</Button>
        : <TaskCardLink href={href} tone="secondary" aria-label={t.openFor(title)}>{t.open}</TaskCardLink>} />
  );
}

type Toasts = ReturnType<typeof useTeacherToasts>;

function NewRecord({ documentId, toasts, onCancel, onSaved }: {
  documentId: string; toasts: Toasts; onCancel: () => void; onSaved: (record: ConsultationRecord) => void;
}) {
  const [versions, setVersions] = useState<VersionsPage["versions"]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [request, setRequest] = useState<{ before: number | null }>({ before: null });
  const [loading, setLoading] = useState(true);
  const [versionError, setVersionError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const pending = useRef(false);
  const topic = useRef<HTMLInputElement>(null);
  const options = versionOptions(versions, dayHr);

  useEffect(() => {
    let live = true;
    void readConsultationVersions(documentId, request.before).then((page) => {
      if (!live) return;
      setLoading(false);
      setVersionError(page === null);
      if (page !== null) {
        setVersions((current) => [...current, ...page.versions]);
        setNext(page.nextBeforeRevision);
      }
    });
    return () => { live = false; };
  }, [documentId, request]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "");
    const checked = checkForm(
      { heldOn: field("heldOn"), revision: field("revision"), topic: field("topic"), agreement: field("agreement") },
      options.map(({ value }) => value),
    );
    if (!checked.ok) {
      if (field("topic").trim() === "") { setInvalid(true); topic.current?.focus(); }
      toasts.show(checked.message);
      return;
    }
    setInvalid(false);
    pending.current = true;
    setSaving(true);
    const saved = await saveConsultation(documentId, checked.value);
    if (saved !== null) return onSaved(saved);
    pending.current = false;
    setSaving(false);
    toasts.show(t.recordError);
  }

  return (
    <Card level={2} title={t.details}>
    <form className={styles.plain} onSubmit={submit} noValidate>
      <div className={styles.pair}>
        <TextField label={t.date} name="heldOn" type="date" defaultValue={todayIso()} />
        <Select key={options[0]?.value ?? "none"} label={t.version} name="revision" defaultValue={options[0]?.value}
          placeholder={options.length === 0 ? t.pickVersion : undefined} options={options} disabled={options.length === 0} />
      </div>
      {loading && <p className="note" role="status">{t.loadingVersions}</p>}
      {versionError && <p className="note" role="alert">{t.versionsError}</p>}
      {!loading && !versionError && next === null && options.length === 0 && <p className="note">{t.emptyVersions}</p>}
      {!loading && (versionError || next !== null) && (
        <div className={styles.acts}><Button tone="secondary" onClick={() => {
          setLoading(true);
          setVersionError(false);
          setRequest({ before: versionError ? request.before : next });
        }}>{versionError ? t.retry : t.olderVersions}</Button></div>
      )}
      <TextField label={t.topic} name="topic" ref={topic} invalid={invalid} />
      <TextArea label={t.agreement} name="agreement" />
      <p className="meta">{t.newNote}</p>
      <div className={styles.acts}>
        <Button type="submit" busy={saving} disabled={options.length === 0}>{saving ? t.saving : t.save}</Button>
        {!saving && <Button tone="secondary" onClick={onCancel}>{t.cancel}</Button>}
      </div>
    </form>
    </Card>
  );
}

function RecordView({ documentId, record, toasts, onList, onAdded }: {
  documentId: string; record: ConsultationRecord; toasts: Toasts; onList: () => void;
  onAdded: (addition: ConsultationRecord["additions"][number]) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const pending = useRef(false);
  const field = useRef<HTMLTextAreaElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const checked = checkAddition(String(new FormData(form).get("text") ?? ""));
    if (!checked.ok) {
      setInvalid(true);
      field.current?.focus();
      toasts.show(checked.message);
      return;
    }
    setInvalid(false);
    pending.current = true;
    setSaving(true);
    const addition = await addConsultationNote(documentId, record.id, checked.text);
    pending.current = false;
    setSaving(false);
    if (addition === null) return void toasts.show(t.additionError);
    onAdded(addition);
    form.reset();
    toasts.show(t.additionSaved);
  }

  return (
    <>
      <Card level={2} title={t.details}>
        <div className={stack.stack}>
          <div className={styles.kv}><span>{t.date}</span><b>{dateHr(record.heldOn)}</b></div>
          <div className={styles.kv}><span>{t.topic}</span><b>{record.topic}</b></div>
          <div className={styles.kv}><span>{t.version}</span><b>{revisionLabel(record.revision)}</b></div>
          <div className={styles.state}><span className={styles.heading}>{t.agreement}</span><span>{record.agreement || t.noAgreement}</span></div>
        </div>
      </Card>
      <Card level={2} title={t.additions}>
        <div className={stack.stack}>
          {record.additions.length === 0 ? <p className="meta">{t.emptyAdditions}</p> : record.additions.map((addition) => (
            <div className={styles.entry} key={addition.id}>
              <span className={styles.who}>{t.additionAuthor}, {momentHr(addition.createdAt)}</span>
              <span>{addition.text}</span>
            </div>
          ))}
          <form className={styles.plain} onSubmit={submit} noValidate>
            <TextArea label={t.additionText} name="text" ref={field} invalid={invalid} readOnly={saving} hint={t.additionNote} />
            <div className={styles.acts}><Button tone="secondary" type="submit" busy={saving}>{saving ? t.saving : t.add}</Button></div>
          </form>
          <p className="meta">{t.additionStudent}</p>
          <div className={styles.acts}><Button tone="secondary" onClick={onList}>{t.allRecords}</Button></div>
        </div>
      </Card>
    </>
  );
}
