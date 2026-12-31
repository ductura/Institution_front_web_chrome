"use client";

// EF-100: the question of the chapter being written, under its row in the left panel. It is kept on this device
// only (with the other left-panel notes), and never enters the text, the export or a submission.
import { useRef, useState } from "react";
import { Dialog, TextArea } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { Foot } from "../shell/sample-parts";
import { parseTextMap, withText } from "./left-model";
import { leftHr } from "./messages.hr";
import { useDeviceValue, useEditorRead } from "./use-left";
import styles from "./ChapterQuestion.module.css";

const t = leftHr.chapterQuestion;

export function ChapterQuestion({ workId, chapterId }: { workId: string; chapterId: string }) {
  const editor = useLocalEditor();
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const [questions, setQuestions] = useDeviceValue("chapter-question", workId, parseTextMap, {});
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const question = questions[chapterId] ?? "";
  const save = () => { setQuestions(withText(questions, chapterId, (draft ?? "").trim())); setDraft(null); };

  return (
    <div className={styles.question} data-chapter-question="">
      <button type="button" data-bare="" disabled={!live} aria-haspopup="dialog"
        aria-label={question ? `${t.label}: ${question}. ${t.edit}` : t.add} onClick={() => setDraft(question)}>
        {question || t.add}
      </button>
      {draft !== null ? (
        <Dialog open sheet title={t.label} onClose={() => setDraft(null)} initialFocus={field}>
          <TextArea ref={field} label={t.label} hint={t.hint} rows={3} value={draft} maxLength={2000}
            onChange={(e) => setDraft(e.currentTarget.value)} />
          <Foot cancel={t.cancel} onCancel={() => setDraft(null)} label={t.save} icon="Check" onPrimary={save} />
        </Dialog>
      ) : null}
    </div>
  );
}
