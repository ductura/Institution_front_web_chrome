"use client";

// N-16 (VIZ-N3): the card "Zahtjevi za mentorstvo" (`zm-h`) with "Odobri" and "Odbij" (dialog `do-h`) as in
// docs/prototip/Ductura_nastavnik.html. The decision logic is the unchanged `submitDecision` of
// src/components/teacher/MentorshipRequests; a note follows only the server's answer (B-6).
// DIZ-MIRNO-ZAHTJEVI: each request is a calm row: the student, the type of the work and when it was sent, then
// "Odobri" and "Odbij". No highlighted surface: the page has many other things and the list is short.
import { Button, CalmGroup, CalmRow, CalmRows, Dialog, TextArea } from "@ductura/ui";
import { useState } from "react";

import { goToSignIn } from "../../../../../../src/client/api";
import { REASON_MAX, type Decision, type MentorshipCall, type MentorshipRequest } from "../../../../../../src/client/mentorship-requests";
import { DEFAULT_REGION } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";
import { submitDecision, type DecisionNote, type RequestsRead } from "../../../../../../src/components/teacher/MentorshipRequests";

const t = messagesHr.mentorshipRequests;
const workTypes: Record<string, string> = messagesHr.teacher.assignment.workTypes;

/**
 * `note` is the outcome of the last decision. The page holds it, because a decision reads the page again
 * and that takes this card down: kept here, the note would be gone before anyone could read it.
 */
export function RequestsCard({ read, here, call, note, onNote, onDecided, onRetry }: {
  read: RequestsRead; here: string; call: MentorshipCall | null; note: DecisionNote | null;
  onNote: (note: DecisionNote | null) => void; onDecided: () => void; onRetry: () => void;
}) {
  const region = useRegion("hr");
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState<{ id: string; decision: Decision } | null>(null);
  const [declining, setDeclining] = useState<MentorshipRequest | null>(null);
  const [reason, setReason] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);

  // "Zahtjev poslan 1. 11. 2026.": the day as written in a sentence, unless the person chose another date format.
  const sentLine = (at: string) => {
    const shown = region.date(at);
    // The default dd.mm.yyyy without its leading zeros and with the spaces of running text.
    const day = region.region.dateFormat === DEFAULT_REGION.dateFormat
      ? shown.split(".").filter(Boolean).map((part) => `${Number(part)}.`).join(" ")
      : shown;
    return t.sentOn.replace("{date}.", day.endsWith(".") ? day : `${day}.`);
  };

  async function decide(request: MentorshipRequest, decision: Decision, text = "") {
    if (busy !== null) return;
    onNote(null);
    setDialogError(null);
    setBusy({ id: request.requestId, decision });
    const next = await submitDecision({ call, refresh: onDecided, signIn: () => goToSignIn(here) }, request, decision, text);
    setBusy(null);
    if (next === null) return;
    if (next.drop) {
      setGone((now) => new Set(now).add(request.requestId));
      setDeclining(null);
      onNote(next);
    } else if (declining !== null) setDialogError(next.text);
    else onNote(next);
  }

  const outcome = note === null ? null : <p className="note" role={note.tone === "alert" ? "alert" : "status"}>{note.text}</p>;
  if (read.kind === "unavailable") {
    return (
      <section aria-label={t.title}>
        <CalmGroup foldable={false} heading={t.title}>
          {outcome}
          <p className="note" role="alert">{t.unavailable}</p>
          <div className="acts"><Button size="small" tone="secondary" onClick={onRetry}>{t.retry}</Button></div>
        </CalmGroup>
      </section>
    );
  }
  const open = read.requests.filter((request) => !gone.has(request.requestId));
  return (
    <section aria-label={t.title}>
      <CalmGroup foldable={false} heading={t.title}>
      {outcome}
      {open.length === 0 ? <p className="note">{t.empty}</p> : (
        <CalmRows label={t.title}>
          {open.map((request) => {
            const name = request.studentName ?? t.unnamed;
            const mine = busy?.id === request.requestId;
            const type = workTypes[request.workType] ?? "";
            const sent = sentLine(request.requestedAt);
            return (
              <CalmRow key={request.requestId} marks={{ "data-testid": "mentorship-request" }}
                title={name} meta={type === "" ? sent : `${type}, ${sent.charAt(0).toLocaleLowerCase("hr")}${sent.slice(1)}`}
                actions={(
                  <>
                    <Button size="small" busy={mine && busy?.decision === "approve"} disabled={busy !== null && !mine}
                      aria-label={`${t.approve}: ${name}`} onClick={() => void decide(request, "approve")}>
                      {mine && busy?.decision === "approve" ? t.approving : t.approve}
                    </Button>
                    <Button size="small" tone="ghost" disabled={busy !== null} aria-label={`${t.decline}: ${name}`}
                      onClick={() => { setDeclining(request); setReason(""); setDialogError(null); }}>
                      {t.decline}
                    </Button>
                  </>
                )} />
            );
          })}
        </CalmRows>
      )}
      </CalmGroup>
      <Dialog open={declining !== null} title={t.dialogTitle} onClose={() => { if (busy === null) setDeclining(null); }}
        dismissible={busy === null} error={dialogError ?? undefined}
        actions={(
          <>
            <Button tone="quiet" disabled={busy !== null} onClick={() => { if (busy === null) setDeclining(null); }}>{t.cancel}</Button>
            <Button busy={busy !== null} onClick={() => declining && void decide(declining, "decline", reason)}>
              {busy !== null ? t.declining : t.confirmDecline}
            </Button>
          </>
        )}>
        <p className="note">{declining ? [declining.studentName ?? t.unnamed, workTypes[declining.workType]].filter(Boolean).join(", ") : ""}</p>
        <TextArea label={t.reason} hint={t.reasonHint} maxLength={REASON_MAX} value={reason} busy={busy !== null}
          onChange={(event) => setReason(event.target.value)} />
      </Dialog>
    </section>
  );
}
