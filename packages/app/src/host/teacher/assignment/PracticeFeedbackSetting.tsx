"use client";

import { ActionRow, Button, Checkbox, FormSection } from "@ductura/ui";
import { useState } from "react";

import { createApi } from "@/client/api";
import { assignmentFormHr } from "../assignment-form/messages.hr";
import { useAssignmentRead } from "./page-state";

const t = assignmentFormHr.submitRules.live;
const title = "Povratna informacija Asistenta na vježbi";
const notes = {
  saved: "Postavka je spremljena na poslužitelju.",
  notSaved: "Postavku trenutačno nije moguće potvrditi. Pokušajte ponovno.",
};

export default function PracticeFeedbackSetting({ assignmentId }: { assignmentId: string }) {
  const path = `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`;
  const input = { params: { assignmentId }, query: undefined, body: undefined };
  const [read, retry] = useAssignmentRead(path, async () => {
    const result = await createApi()("teacher.practice-feedback.get", input);
    if (result.ok) return { kind: "ready", value: result.body.enabled };
    return { kind: result.status === 401 ? "signedOut" : "unavailable" };
  });
  const [saved, setSaved] = useState<boolean>();
  const [edit, setEdit] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"saved" | "notSaved">();
  const current = saved ?? (read?.kind === "ready" ? read.value : undefined);

  async function save() {
    if (edit === undefined || edit === current || busy) return;
    setBusy(true);
    setNote(undefined);
    try {
      const result = await createApi()("teacher.practice-feedback.put", { ...input, body: { enabled: edit } });
      if (result.ok) {
        setSaved(result.body.enabled);
        setEdit(undefined);
        setNote("saved");
      } else {
        setNote("notSaved");
        if (result.status === 401 || result.status === 404) {
          setSaved(undefined);
          setEdit(undefined);
          retry();
        }
      }
    } catch {
      setNote("notSaved");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <FormSection id="practice-feedback-setting" title={title}>
        {read === null || read.kind === "signedOut" ? <p role="status">{t.loading}</p>
          : read.kind !== "ready" ? <>
            <p role="alert">{t.unavailable}</p>
            <Button type="button" tone="secondary" onClick={retry}>{t.retry}</Button>
          </> : <>
            <Checkbox label="Dopusti povratnu informaciju Asistenta" checked={edit ?? current ?? false}
              disabled={busy} onChange={(event) => { setEdit(event.target.checked); setNote(undefined); }} />
            {note && <p role={note === "saved" ? "status" : "alert"}>{notes[note]}</p>}
            <ActionRow>
              <Button type="button" disabled={busy || edit === undefined || edit === current} onClick={() => void save()}>
                Spremi postavku povratne informacije
              </Button>
            </ActionRow>
          </>}
      </FormSection>
    </div>
  );
}
