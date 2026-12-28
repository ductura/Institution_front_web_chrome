"use client";

// PODUDARNOST: how the share of "Provjera podudarnosti" is counted for one assignment. The section exists only where
// the check does; a mentoring assignment answers 404 and shows nothing. The student reads the same settings with the
// work, before the first check and before submission.
import { ActionRow, Button } from "@ductura/ui";
import { useState } from "react";

import { readAssignmentSimilarity, saveAssignmentSimilarity } from "../../../../../../src/client/work-similarity";
import { similarityMessages } from "../../shared/similarity/messages.hr";
import { CATEGORIES } from "../../shared/similarity/model";
import { changes, presetList, SettingsFields } from "../../shared/similarity/SettingsPanel";
import { fromAssignment, sameSettings, toAssignment, type Settings } from "../../shared/similarity/settings";
import styles from "../../shared/similarity/similarity.module.css";
import { useAssignmentRead } from "./page-state";

const t = similarityMessages.teacher;

export default function SimilaritySetting({ assignmentId }: { assignmentId: string }) {
  const [read, retry] = useAssignmentRead(`/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`, () => readAssignmentSimilarity(assignmentId));
  const [saved, setSaved] = useState<Settings | null>(null);
  const [edit, setEdit] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<"saved" | "failed" | "unconfirmed" | null>(null);

  if (read === null || read.kind === "signedOut" || read.kind === "notFound" || read.kind === "notTeacher") return null;
  if (read.kind === "ready" && !read.value.enabled) return null;
  const current = saved ?? (read.kind === "ready" ? fromAssignment(read.value.settings) : null);
  const settings = edit ?? current;
  const body = settings === null ? null : toAssignment(settings);

  async function save() {
    if (body === null || busy) return;
    setBusy(true);
    setNote(null);
    const answer = await saveAssignmentSimilarity(assignmentId, body);
    setBusy(false);
    if (answer.kind === "ready") { setSaved(fromAssignment(answer.value.settings)); setEdit(null); setNote("saved"); return; }
    if (answer.kind === "signedOut" || answer.kind === "notFound") return retry();
    setNote(answer.kind === "unconfirmed" ? "unconfirmed" : "failed");
  }

  return <details data-setting="">
    <summary>{similarityMessages.title}</summary>
    <div id="podudarnost-zadatka" tabIndex={-1} className="card">
      {settings === null || current === null ? <>
        <p role="alert">{t.unavailable}</p>
        <Button type="button" tone="secondary" onClick={retry}>{similarityMessages.retry}</Button>
      </> : <div className={styles.assignment}>
        <p>{t.about}</p>
        <SettingsFields settings={settings} share={null} presets={presetList} categories={CATEGORIES} kinds={["paper", "web"]} disabled={busy}
          onChange={(next) => { setEdit(next); setNote(null); }} />
        <p className={styles.quiet} data-similarity-student="">{body === null ? t.incomplete : body.own ? `${t.studentReads} ${changes(settings)}` : t.usual}</p>
        {note !== null && <p role={note === "saved" ? "status" : "alert"}>{t[note]}</p>}
        <ActionRow><Button type="button" disabled={busy || body === null || sameSettings(settings, current)} onClick={() => void save()}>{t.save}</Button></ActionRow>
      </div>}
    </div>
  </details>;
}
