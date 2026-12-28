"use client";
import { Report, day as expiryDay } from "../reports/Report";

import { Button, Dialog, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { zagrebLocalMinute } from "@/lib/i18n/zagreb";

import { openCount, readTransferPreview, type PendingTransfer } from "../mentor-transfer/transfer";
import { RowAction } from "../RowAction";
import { personActionMessages as t } from "./messages.hr";
import { expiryInstant, MAX_REASON, offboardPerson, setRoleExpiry, type Refusal } from "./person-actions";

export type PersonAction = { readonly kind: "expiry" | "leave"; readonly role?: "teacher" | "admin"; readonly personId: string; readonly name: string };

type Props = {
  readonly asked: PersonAction;
  /** Closes without a result. */
  readonly onClose: () => void;
  /** The server's answer, or "check": the lists are to be read again. After a departure, what is left to transfer;
   *  `onlyIfGone` when the departure was not confirmed, so the lists decide whether it happened. */
  readonly onDone: (line: string, left?: PendingTransfer, onlyIfGone?: boolean) => void;
};

const today = (): string => zagrebLocalMinute(new Date().toISOString()).slice(0, 10);

/** What the person still holds, read before the decision. A failed read is said, never shown as zero. */
function Duties({ held, leaving }: { held: PendingTransfer | null | undefined; leaving: boolean }) {
  const d = t.duties;
  if (held === undefined) return <p role="status">{d.loading}</p>;
  if (held === null) return <p role="alert">{d.unavailable}</p>;
  if (openCount(held) === 0) return <p>{d.none}</p>;
  return (
    <>
      <p><strong>{d.counts.replace("{mentorships}", String(held.mentorships.length))
        .replace("{committees}", String(held.committees.length)).replace("{courses}", String(held.courses.length))}</strong></p>
      <p>{leaving ? d.leave : d.expiry}{held.courses.length > 0 ? ` ${d.courses}` : null}</p>
    </>
  );
}

/** The one dialog of both actions. Nothing is shown as done before the server says so. */
export function PersonActionDialog({ asked, onClose, onDone }: Props) {
  const leaving = asked.kind === "leave";
  const [day, setDay] = useState("");
  const [reason, setReason] = useState("");
  const [working, setWorking] = useState(false);
  const [refused, setRefused] = useState<Refusal | null>(null);
  const [problem, setProblem] = useState<"day" | "reason" | null>(null);
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const unknown = refused === "unknown";
  // undefined while it is read, null when it could not be.
  const [held, setHeld] = useState<PendingTransfer | null | undefined>(undefined);
  const reading = asked.role !== "admin" && held === undefined;
  useEffect(() => {
    if (asked.role === "admin") return;
    let live = true;
    void readTransferPreview(asked.personId).then((read) => { if (live) setHeld(read.kind === "ok" ? read.value : null); });
    return () => { live = false; };
  }, [asked.personId, asked.role]);

  const run = async (write: () => Promise<{ refused: Refusal } | { line: string; left?: PendingTransfer }>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    setRefused(null);
    setProblem(null);
    const answer = await write();
    inFlight.current = false;
    setWorking(false);
    if ("line" in answer) onDone(answer.line, answer.left);
    else setRefused(answer.refused);
  };

  const expiry = (expiresAt: string | null) => run(async () => {
    const { kind } = await setRoleExpiry(asked.personId, asked.role ?? "teacher", expiresAt, reason);
    if (kind === "changed") return { line: expiresAt === null ? t.expiry.removed : t.expiry.setDone };
    return kind === "unchanged" ? { line: t.expiry.unchanged } : { refused: kind };
  });

  const check = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (!leaving) return onDone(t.checked);
    const after = await readTransferPreview(asked.personId);
    const left = after.kind === "ok" ? after.value : held;
    // Unread both before and after: say that what the person holds is not known.
    onDone(left ? t.checked : `${t.checked} ${t.duties.unavailable}`, left ?? undefined, true);
  };

  const set = () => {
    const at = expiryInstant(day);
    if (at === null) setProblem("day");
    else void expiry(at);
  };

  const leave = () => {
    if (reason.trim() === "") return setProblem("reason");
    void run(async () => {
      const outcome = await offboardPerson(asked.personId, reason);
      if (outcome.kind !== "done") return { refused: outcome.kind };
      const line = outcome.value.offboardingId === null ? t.leave.nothing : t.leave.done;
      // Read again for the transfer; if that fails, what was read before the decision still stands.
      const after = await readTransferPreview(asked.personId);
      const left = after.kind === "ok" ? after.value : held;
      return {
        line: line.replace("{roles}", String(outcome.value.revokedRoles)).replace("{sessions}", String(outcome.value.closedSessions))
          + (left ? "" : ` ${t.duties.unavailable}`),
        left: left ?? undefined,
      };
    });
  };

  return (
    <Dialog
      open
      title={leaving ? t.leave.title : asked.role === "admin" ? "Rok administratorske uloge" : t.expiry.title}
      dismissible={!working}
      onClose={unknown ? () => void check() : onClose}
      initialFocus={safe}
      error={refused ? (leaving && refused === "forbidden" ? t.leave.forbidden : t.outcome[refused]) : undefined}
      actions={unknown ? (
        <Button onClick={() => void check()}>{t.check}</Button>
      ) : (
        <>
          <Button busy={working} disabled={reading} onClick={leaving ? leave : set}>{leaving ? t.leave.confirm : t.expiry.set}</Button>
          {leaving ? null : <RowAction disabled={working} onClick={() => void expiry(null)}>{t.expiry.remove}</RowAction>}
          <RowAction ref={safe} disabled={working} onClick={onClose}>{t.cancel}</RowAction>
        </>
      )}
    >
      <p>{t.person}: <strong>{asked.name}</strong></p>
      {asked.role !== "admin" && <Duties held={held} leaving={leaving} />}
      {!leaving && <Report title="Trenutačni rok" operation="institution.role-expiry.get" params={{ userId: asked.personId, role: asked.role ?? "teacher" }}>
        {data => <p>{data.expiresAt === null ? "Rok nije postavljen." : expiryDay(data.expiresAt)}</p>}
      </Report>}
      {leaving ? <ul>{t.leave.points.map((point) => <li key={point}>{point}</li>)}</ul> : (
        <TextField type="date" label={t.expiry.day} hint={t.expiry.dayHint} min={today()} value={day} disabled={working}
          error={problem === "day" ? t.expiry.dayInvalid : undefined} onChange={(event) => setDay(event.currentTarget.value)} />
      )}
      <TextField label={leaving ? t.reason : t.reasonOptional} hint={t.reasonHint} maxLength={MAX_REASON} value={reason} disabled={working}
        error={problem === "reason" ? t.leave.reasonRequired : undefined} onChange={(event) => setReason(event.currentTarget.value)} />
    </Dialog>
  );
}
