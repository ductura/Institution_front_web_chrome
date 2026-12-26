"use client";

import { Button, Dialog, TextField } from "@ductura/ui";
import { useRef, useState } from "react";

import { RowAction } from "../RowAction";
import { personActionMessages as t } from "./messages.hr";
import { expiryInstant, MAX_REASON, offboardPerson, setRoleExpiry, type Refusal } from "./person-actions";

export type PersonAction = { readonly action: "expiry" | "leave"; readonly personId: string; readonly name: string };

type Props = {
  readonly asked: PersonAction;
  /** Closes without a result. */
  readonly onClose: () => void;
  /** The server's answer, or "check": the lists are to be read again. */
  readonly onDone: (line: string) => void;
};

const today = (now = new Date()): string =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

/** The one dialog of both actions. Nothing is shown as done before the server says so. */
export function PersonActionDialog({ asked, onClose, onDone }: Props) {
  const leaving = asked.action === "leave";
  const [day, setDay] = useState("");
  const [reason, setReason] = useState("");
  const [working, setWorking] = useState(false);
  const [refused, setRefused] = useState<Refusal | null>(null);
  const [problem, setProblem] = useState<"day" | "reason" | null>(null);
  const inFlight = useRef(false);
  const safe = useRef<HTMLButtonElement>(null);
  const unknown = refused === "unknown";

  const run = async (write: () => Promise<{ refused: Refusal } | { line: string }>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setWorking(true);
    setRefused(null);
    setProblem(null);
    const answer = await write();
    inFlight.current = false;
    setWorking(false);
    if ("line" in answer) onDone(answer.line);
    else setRefused(answer.refused);
  };

  const expiry = (expiresAt: string | null) => run(async () => {
    const { kind } = await setRoleExpiry(asked.personId, "teacher", expiresAt, reason);
    if (kind === "changed") return { line: expiresAt === null ? t.expiry.removed : t.expiry.setDone };
    return kind === "unchanged" ? { line: t.expiry.unchanged } : { refused: kind };
  });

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
      return { line: line.replace("{roles}", String(outcome.value.revokedRoles)).replace("{sessions}", String(outcome.value.closedSessions)) };
    });
  };

  return (
    <Dialog
      open
      title={leaving ? t.leave.title : t.expiry.title}
      dismissible={!working}
      onClose={unknown ? () => onDone("") : onClose}
      initialFocus={safe}
      error={refused ? t.outcome[refused] : undefined}
      actions={unknown ? (
        <Button onClick={() => onDone("")}>{t.check}</Button>
      ) : (
        <>
          <Button busy={working} onClick={leaving ? leave : set}>{leaving ? t.leave.confirm : t.expiry.set}</Button>
          {leaving ? null : <RowAction disabled={working} onClick={() => void expiry(null)}>{t.expiry.remove}</RowAction>}
          <RowAction ref={safe} disabled={working} onClick={onClose}>{t.cancel}</RowAction>
        </>
      )}
    >
      <p>{t.person}: <strong>{asked.name}</strong></p>
      {leaving ? <ul>{t.leave.points.map((point) => <li key={point}>{point}</li>)}</ul> : (
        <TextField type="date" label={t.expiry.day} hint={t.expiry.dayHint} min={today()} value={day} disabled={working}
          error={problem === "day" ? t.expiry.dayInvalid : undefined} onChange={(event) => setDay(event.currentTarget.value)} />
      )}
      <TextField label={leaving ? t.reason : t.reasonOptional} hint={t.reasonHint} maxLength={MAX_REASON} value={reason} disabled={working}
        error={problem === "reason" ? t.leave.reasonRequired : undefined} onChange={(event) => setReason(event.currentTarget.value)} />
    </Dialog>
  );
}
