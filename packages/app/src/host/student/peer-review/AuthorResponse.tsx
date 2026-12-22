"use client";

import { useRef, useState } from "react";
import { Button, TextArea } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { type createApi, goToSignIn } from "@/client/api";
import { Lines } from "./Frame";
import { peerReviewText as t } from "./messages.hr";
import { checkText, MAX_TEXT } from "./model";
import { sendResponse, type ReceivedView } from "./read";

const m = t.moderation;

// Only the anonymous received projection reaches this component. There is no lookup of a reviewer.
export function AuthorResponse({ assignmentId, review, call, here, onReread }: {
  assignmentId: string; review: ReceivedView["reviews"][number]; call: () => ReturnType<typeof createApi>; here: string; onReread: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);

  if (!review.moderated) return null;
  const response = review.response ?? saved;
  if (response !== null) return (
    <section>
      {saved !== null && <p role="status">{m.saved}</p>}
      <h3>{m.response}</h3>
      <Lines text={response} />
    </section>
  );

  function ask() {
    const checked = checkText(draft);
    if (!checked.text) return setError(checked.error ? t.errors[checked.error] : m.responseEmpty);
    setError(null);
    setConfirmed(checked.text);
  }

  async function send() {
    if (confirmed === null || writing.current || blocked) return;
    writing.current = true;
    setBusy(true);
    const outcome = await sendResponse(call(), assignmentId, review.reviewId, confirmed);
    writing.current = false;
    setBusy(false);
    setConfirmed(null);
    if (outcome === "signedOut") return goToSignIn(here);
    if (outcome === "done") return setSaved(confirmed);
    if (outcome === "conflict" || outcome === "notFound") setBlocked(true);
    setError({ conflict: m.sentBefore, notFound: m.unavailable, invalid: t.errors.invalid, unknown: m.unknown }[outcome]);
  }

  return (
    <section>
      <TextArea label={m.response} hint={m.responseHint} placeholder={m.responsePlaceholder} maxLength={MAX_TEXT * 2}
        value={draft} busy={busy} readOnly={blocked} onChange={(e) => { setDraft(e.target.value); setError(null); }} />
      {error && <p role="alert">{error}</p>}
      <p>{blocked ? <Button tone="secondary" onClick={onReread}>{t.list.receivedLink}</Button> : <Button onClick={ask} disabled={busy}>{m.save}</Button>}</p>
      <StudentConfirmation open={confirmed !== null} title={m.confirmResponse} onClose={() => { if (!busy) setConfirmed(null); }} dismissible={!busy}
        actions={(
          <>
            <Button tone="quiet" disabled={busy} onClick={() => setConfirmed(null)}>{t.work.confirmNo}</Button>
            <Button busy={busy} disabled={busy} onClick={() => void send()}>{busy ? t.work.sending : t.work.confirmYes}</Button>
          </>
        )}>
        <p>{m.responseHint}</p>
        {confirmed !== null && <Lines text={confirmed} />}
      </StudentConfirmation>
    </section>
  );
}
