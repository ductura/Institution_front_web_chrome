"use client";

import { useEffect, useRef, useState } from "react";
import { Button, ListRow, ListRows, TextArea } from "@ductura/ui";
import type { TextAnchor } from "@/domain/collaboration";

import {
  accessAfter, accessFrom, accessNote, checkSent, directEditBadge, editError, editMessage, editRows, readEdits,
  sameEdit, segmentMark, sendable, submitTeacherEdit,
  type EditAccess, type EditList, type MarkedSegment, type TeacherEdit, type TeacherEditPort,
} from "./model";
import { directEditMessages as text } from "./messages.hr";
import styles from "./TeacherDirectEdit.module.css";

type Doubt = { readonly edit: TeacherEdit; readonly before: readonly string[] };

export type TeacherDirectEditProps = {
  assignmentId: string;
  port: TeacherEditPort;
  segments: readonly MarkedSegment[];
  /** The part of the work the teacher marked; without one there is nothing to edit. */
  anchor?: TextAnchor | null;
  /** Whether a quote is still in the shown text; absent when that is not known. */
  locate?: (anchor: TextAnchor) => boolean;
  writable?: boolean;
};

/**
 * The teacher's direct-edit area on a work (WEB-1703; M6.4; ARH-E6). The marked quote is edited in
 * a field that opens only while the student allows it, and is sent as a suggestion that the
 * student's editor applies. Typed text is never dropped by a refusal, and a send with a lost answer
 * keeps the field closed until the list of suggestions says what happened.
 */
export default function TeacherDirectEdit(
  { assignmentId, port, segments, anchor = null, locate, writable = true }: TeacherDirectEditProps,
) {
  const [access, setAccess] = useState<EditAccess | null>(null);
  const [list, setList] = useState<EditList | null>(null);
  const [held, setHeld] = useState<TeacherEdit | null>(null);
  const [doubt, setDoubt] = useState<Doubt | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** An edit whose answer was lost; kept past "absent" so that a late arrival is still recognised. */
  const lost = useRef<Doubt | null>(null);
  /** A send makes every read started before it stale. */
  const turn = useRef(0);
  const noteRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const mine = ++turn.current;
    const current = () => turn.current === mine;
    void port.read(assignmentId)
      .then((read) => { if (current()) setAccess(accessFrom(read)); })
      .catch(() => { if (current()) setAccess({ kind: "locked", reason: "unavailable" }); });
    if (writable) void readEdits(port, assignmentId).then((next) => { if (current()) setList(next); });
    return () => { turn.current++; };
  }, [assignmentId, port, attempt, writable]);

  // The pressed button can disappear with the field; the keyboard then continues from the outcome.
  useEffect(() => {
    if (note !== null && document.activeElement === document.body) noteRef.current?.focus();
  }, [note, access, doubt]);

  if (access === null) return null;
  const open = access.kind === "open";
  const canType = open && writable && doubt === null;
  const edit = held ?? (anchor && { anchor, text: anchor.quote });
  const ready = edit && sendable(edit);
  const moved = held !== null && anchor !== null && !sameEdit({ anchor, text: "" }, { anchor: held.anchor, text: "" });

  const finish = () => { lost.current = null; setDoubt(null); setHeld(null); };

  const send = async () => {
    if (!ready || busy) return;
    const mine = ++turn.current;
    setBusy(true);
    setNote(null);
    const before = lost.current && sameEdit(lost.current.edit, ready) ? lost.current.before : undefined;
    const result = await submitTeacherEdit(port, assignmentId, access, ready, before);
    if (turn.current !== mine) return;
    setBusy(false);
    setNote(editMessage(result));
    setAccess(accessAfter(access, result));
    if (result.kind === "unknown") {
      lost.current = { edit: ready, before: result.before };
      setHeld(ready);
      setDoubt(lost.current);
    } else if (result.kind === "sent" || result.kind === "already") finish();
    const next = await readEdits(port, assignmentId);
    if (turn.current === mine) setList(next);
  };

  const check = async () => {
    if (!doubt || busy) return;
    const mine = ++turn.current;
    setBusy(true);
    const found = await checkSent(port, assignmentId, doubt.edit, doubt.before);
    if (turn.current !== mine) return;
    setBusy(false);
    if (found === "sent") finish();
    if (found === "absent") setDoubt(null);
    setNote({ sent: text.already, absent: text.absent, unknown: text.unknown, signedOut: text.signedOut }[found]);
    setAttempt((n) => n + 1);
  };

  const refresh = () => { if (doubt === null) setNote(null); setAttempt((n) => n + 1); };

  const rows = list?.kind === "ready" ? editRows(list.rows, access, locate) : [];
  const status = accessNote(access);

  return (
    <section className={styles.area} aria-label={text.title}>
      <div className={styles.body}>
        <h2 className={styles.title}>{text.title}</h2>
        <p className={styles.quiet}>
          <span className={styles.badge} data-direct-edit-badge={open ? "on" : "off"}>{directEditBadge(open)}</span>
          {status !== note ? <>. {status}</> : null}
        </p>
        {segments.length > 0 ? (
          <div>
            {segments.map((segment, index) => {
              const mark = segmentMark(segment);
              return (
                <p key={index} data-author={segment.author}>
                  {mark !== null ? <strong>{mark}: </strong> : null}{segment.text}
                </p>
              );
            })}
          </div>
        ) : null}
        {open && !writable ? <p role="status">{text.noRoute}</p> : null}
        {canType || held !== null ? (
          <div className={styles.form}>
            {edit ? <p className={styles.quote}><span>{text.quote}:</span> <q>{edit.anchor.quote}</q></p> : null}
            <TextArea
              rows={2}
              label={text.field}
              hint={edit ? text.hint : text.selectFirst}
              error={edit && canType ? editError(edit) ?? undefined : undefined}
              readOnly={!canType || !edit || busy}
              value={edit?.text ?? ""}
              onChange={(event) => { if (edit) setHeld({ anchor: edit.anchor, text: event.target.value }); }}
            />
            {canType ? (
              <div className={styles.actions}>
                <Button busy={busy} busyLabel={text.sending} disabled={!ready} onClick={() => void send()}>{text.send}</Button>
                {moved ? (
                  <Button tone="secondary" disabled={busy} onClick={() => setHeld({ anchor, text: held.text })}>{text.retarget}</Button>
                ) : null}
                {held ? (
                  <Button tone="quiet" disabled={busy} onClick={() => { setHeld(null); setNote(null); }}>{text.cancel}</Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <p ref={noteRef} className={styles.note} tabIndex={-1} role="status" aria-live="polite">{note}</p>
        {doubt ? <div className={styles.actions}><Button busy={busy} onClick={() => void check()}>{text.check}</Button></div> : null}
        {access.kind === "locked" && access.reason === "unavailable" ? (
          <div className={styles.actions}><Button tone="secondary" disabled={busy} onClick={refresh}>{text.retry}</Button></div>
        ) : null}
        {rows.length > 0 || list?.kind === "unavailable" ? (
          <div className={styles.sent}>
            <div className={styles.head}>
              <h3 className={styles.subtitle}>{text.listTitle}</h3>
              <Button tone="ghost" size="small" disabled={busy} onClick={refresh}>{text.refresh}</Button>
            </div>
            {rows.length > 0 ? (
              <ListRows label={text.listTitle}>
                {rows.map((row) => (
                  <ListRow key={row.id} name={row.name} meta={<><span className={styles.state}>{row.state}</span>{row.meta ? <> · {row.meta}</> : null}</>} />
                ))}
              </ListRows>
            ) : <p>{text.listFailed}</p>}
          </div>
        ) : null}
      </div>
    </section>
  );
}
