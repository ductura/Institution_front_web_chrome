"use client";

// The rubric on the assignment's edit page: read with teacher.assignment-rubric.get, saved with
// teacher.assignment-rubric.put and the version that was read. A 409 never overwrites: it says so and reads again.
import { Button } from "@ductura/ui";
import { useEffect, useMemo, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "@/components/shell/nav";

import { useHost } from "../../context";
import { rubricLiveHr as t } from "./messages.hr";
import { readRubric, replaceRubric, type Call } from "./port";
import { RubricField } from "./RubricField";
import { checkRubric, type Rubric, type RubricErrors } from "./rubric-model";

type Read = { kind: "ready"; version: number; scaleKnown: boolean } | { kind: "signedOut" | "notFound" | "unavailable" };
type Note = { tone: "status" | "alert"; text: string };

export default function RubricLive({ assignmentId, client }: { assignmentId: string; client?: Call }) {
  const { base } = useHost();
  const call = useMemo(() => client ?? createApi(), [client]);
  const [read, setRead] = useState<Read | null>(null);
  const [rubric, setRubric] = useState<Rubric>([]);
  const [errors, setErrors] = useState<RubricErrors | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  // A "take over" read is running: saving now would send the old criteria while the form is about to change.
  const [taking, setTaking] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const here = `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`;

  useEffect(() => {
    let live = true;
    void readRubric(call, assignmentId).then((answer) => {
      if (!live) return;
      if (answer.kind === "signedOut") goToSignIn(appHref(base, here));
      setErrors(undefined);
      if (answer.kind === "ready") { setRubric(answer.rubric); setRead({ kind: "ready", version: answer.version, scaleKnown: answer.scaleKnown }); }
      else if (answer.kind === "empty") { setRubric([]); setRead({ kind: "ready", version: answer.version, scaleKnown: true }); }
      else setRead(answer);
    });
    return () => { live = false; };
  }, [call, assignmentId, attempt, base, here]);

  async function save() {
    if (read?.kind !== "ready" || busy || taking) return;
    const found = checkRubric(rubric);
    if (found.list !== undefined || Object.keys(found.fields).length > 0) {
      setErrors(found);
      setNote({ tone: "alert", text: t.summary });
      return;
    }
    if (rubric.length === 0) { setNote({ tone: "alert", text: t.nothing }); return; }
    setErrors(undefined);
    setBusy(true);
    setNote(null);
    const outcome = await replaceRubric(call, assignmentId, rubric, read.version, read.scaleKnown);
    setBusy(false);
    if (outcome.kind === "saved") { setRead({ ...read, version: outcome.version }); setNote({ tone: "status", text: t.saved(outcome.version) }); return; }
    if (outcome.kind === "signedOut") return goToSignIn(appHref(base, here));
    if (outcome.kind === "conflict") {
      // The server holds another version: show it, do not overwrite it. The note is set after the new read starts.
      setNote({ tone: "alert", text: t.conflict });
      setRead(null);
      setAttempt((n) => n + 1);
      return;
    }
    setNote({ tone: "alert", text: outcome.kind === "unconfirmed" ? t.unconfirmed : t.failed });
  }

  if (read === null) return <p role="status" className="meta">{t.loading}{note !== null && <span role="alert"> {note.text}</span>}</p>;
  if (read.kind !== "ready") {
    return (
      <section className="card" aria-labelledby="rubric-live-h">
        <h2 id="rubric-live-h">{t.heading}</h2>
        <p role="alert">{read.kind === "notFound" ? t.missing : read.kind === "signedOut" ? t.signedOut : t.unavailable}</p>
        <Button type="button" tone="secondary" onClick={() => { setRead(null); setNote(null); setAttempt((n) => n + 1); }}>{t.retry}</Button>
      </section>
    );
  }
  return (
    <div className="card">
      <p className="meta">{t.version(read.version)}</p>
      {/* Locked while the PUT runs: the confirmation must describe exactly the criteria that were sent. */}
      <fieldset disabled={busy}>
        <RubricField value={rubric} onChange={(next) => { setNote(null); setRubric(next); }} errors={errors}
          exceptAssignmentId={assignmentId} client={call} onTakingChange={setTaking} scaleHidden={!read.scaleKnown} />
      </fieldset>
      {note !== null && <p role={note.tone === "alert" ? "alert" : "status"} className="note">{note.text}</p>}
      <Button type="button" onClick={() => void save()} busy={busy} disabled={taking}>{busy ? t.saving : t.save}</Button>
    </div>
  );
}
