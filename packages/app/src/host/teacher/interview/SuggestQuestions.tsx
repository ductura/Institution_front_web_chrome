"use client";

import { Button, TextArea } from "@ductura/ui";
import { useState } from "react";

import { useLocale } from "../../../i18n/LocaleProvider";
import stack from "../work/card-stack.module.css";
import type { InterviewOutcome, InterviewSuggestions, InterviewTeacherPort } from "./port";
import { draftError, draftsOf, suggestFailure, type Draft } from "./suggest-model";

type Props = {
  port: InterviewTeacherPort;
  documentId: string;
  /** Saves one kept question like a question typed by hand; the page reads the preparation again after it. */
  keep: (questionText: string) => Promise<InterviewOutcome<unknown>>;
};

/**
 * "Predloži pitanja za razgovor": the Assistant's suggestion for the teacher or mentor of a submitted work. The
 * list is marked as the Assistant's and as unreliable; each question can be edited, discarded or saved, and only a
 * saved question reaches the student (C-4). Nothing here scores, ranks or says anything about authorship.
 */
export default function SuggestQuestions({ port, documentId, keep }: Props) {
  const m = useLocale().app.interviewSuggest;
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Pick<InterviewSuggestions, "revision" | "truncated"> | null>(null);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<Readonly<Record<number, string>>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const ask = async () => {
    setBusy(true); setNotice(null); setErrors({});
    const out = await port.suggest(documentId).catch((): InterviewOutcome<never> => ({ kind: "unavailable" }));
    setBusy(false);
    if (out.kind !== "ok") { setNotice(suggestFailure(out, m)); return; }
    setResult({ revision: out.value.revision, truncated: out.value.truncated });
    setDrafts(draftsOf(out.value.questions));
  };
  const drop = (id: number) => setDrafts((all) => all.filter((d) => d.id !== id));
  const save = async (d: Draft) => {
    const error = draftError(d.text, m);
    if (error !== null) { setErrors((e) => ({ ...e, [d.id]: error })); return; }
    setErrors((e) => { const { [d.id]: _gone, ...rest } = e; return rest; });
    const out = await keep(d.text.trim()).catch((): InterviewOutcome<never> => ({ kind: "unavailable" }));
    // Success is shown only after the server confirms (B-6); a failure keeps the draft as the teacher wrote it.
    if (out.kind === "ok") { drop(d.id); setNotice(m.saved); return; }
    setNotice(out.kind === "signedOut" ? null : out.kind === "unavailable" ? m.saveUnconfirmed : m.saveFailed);
  };

  return (
    <section className={stack.stack} aria-labelledby="suggest-title">
      <h3 id="suggest-title">{m.title}</h3>
      <p>{m.intro}</p>
      <div className={stack.acts}>
        <Button tone="quiet" disabled={busy} onClick={() => void ask()}>{busy ? m.suggesting : m.suggest}</Button>
        {drafts.length > 1 && <Button tone="quiet" onClick={() => setDrafts([])}>{m.discardAll}</Button>}
      </div>
      {result !== null && drafts.length > 0 && (
        <div className={stack.stack}>
          <p><strong>{m.tag}</strong></p>
          <p>{m.unreliable}</p>
          <p>{m.revision(result.revision)}{result.truncated ? ` ${m.truncated}` : ""}</p>
          <ol className={stack.stack}>
            {drafts.map((d, i) => (
              <li key={d.id} className={stack.stack}>
                <TextArea label={m.itemLabel(i + 1)} value={d.text} error={errors[d.id]}
                  onChange={(e) => setDrafts((all) => all.map((x) => (x.id === d.id ? { ...x, text: e.target.value } : x)))} />
                <div className={stack.acts}>
                  <Button onClick={() => void save(d)}>{m.save}</Button>
                  <Button tone="quiet" onClick={() => drop(d.id)}>{m.discard}</Button>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
      {result !== null && drafts.length === 0 && notice === null && <p role="status">{m.none}</p>}
      {notice !== null && <p role="status">{notice}</p>}
    </section>
  );
}
