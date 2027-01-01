"use client";

// ED-NOV-16: which types of sources the instructions of the assignment allow. Only the types a student can write are
// offered (SOURCE_TYPES of the document); a type the rule already names and the page does not offer is kept on save.
import { ActionRow, Button, Checkbox, TextArea } from "@ductura/ui";
import { useState } from "react";

import { readAssignmentSourceRule, saveAssignmentSourceRule, type AssignmentSourceRule } from "../../../../../../src/client/assignment-source-rule";
import { SOURCE_TYPES } from "../../../../../editor-core/src/document/document/schema";
import { sourceRuleHr } from "../../editor/sources-mention/source-rule.hr";
import { useAssignmentRead } from "./page-state";
import { teacherSourceRuleHr as t } from "./source-rule.hr";

type Draft = { readonly types: readonly string[]; readonly note: string };
const draftOf = (rule: AssignmentSourceRule): Draft => ({ types: rule.allowedTypes, note: rule.note ?? "" });
const noteOf = (draft: Draft) => draft.note.trim() || null;
const same = (a: Draft, b: Draft) => noteOf(a) === noteOf(b) && [...a.types].sort().join() === [...b.types].sort().join();

export default function SourceRuleSetting({ assignmentId }: { assignmentId: string }) {
  const [read, retry] = useAssignmentRead(`/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`, () => readAssignmentSourceRule(assignmentId));
  const [saved, setSaved] = useState<Draft | null>(null);
  const [edit, setEdit] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<"saved" | "failed" | "unconfirmed" | null>(null);

  if (read === null || read.kind === "signedOut" || read.kind === "notFound" || read.kind === "notTeacher") return null;
  const current = saved ?? (read.kind === "ready" ? draftOf(read.value) : null);
  const draft = edit ?? current;
  const change = (next: Draft) => { setEdit(next); setMessage(null); };

  async function save() {
    if (draft === null || busy) return;
    setBusy(true);
    setMessage(null);
    const answer = await saveAssignmentSourceRule(assignmentId, { allowedTypes: [...draft.types], note: noteOf(draft) });
    setBusy(false);
    if (answer.kind === "ready") { setSaved(draftOf(answer.value)); setEdit(null); setMessage("saved"); return; }
    if (answer.kind === "signedOut" || answer.kind === "notFound") return retry();
    setMessage(answer.kind === "unconfirmed" ? "unconfirmed" : "failed");
  }

  return <details data-setting="">
    <summary>{t.title}</summary>
    <div id="vrste-izvora-zadatka" tabIndex={-1} className="card">
      {draft === null || current === null ? <>
        <p role="alert">{t.unavailable}</p>
        <Button type="button" tone="secondary" onClick={retry}>{t.retry}</Button>
      </> : <>
        <p>{t.about}</p>
        {SOURCE_TYPES.map((type) => <Checkbox key={type} label={sourceRuleHr.types[type]} disabled={busy} checked={draft.types.includes(type)}
          onChange={(event) => change({ ...draft, types: event.target.checked ? [...draft.types, type] : draft.types.filter((one) => one !== type) })} />)}
        <TextArea label={t.note} rows={2} maxLength={500} disabled={busy} value={draft.note} onChange={(event) => change({ ...draft, note: event.target.value })} />
        {message !== null && <p role={message === "saved" ? "status" : "alert"}>{t[message]}</p>}
        <ActionRow><Button type="button" disabled={busy || same(draft, current)} onClick={() => void save()}>{t.save}</Button></ActionRow>
      </>}
    </div>
  </details>;
}
