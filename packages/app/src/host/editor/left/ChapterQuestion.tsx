"use client";

// EF-100: the question of the chapter being written, under its row in the left panel. It is kept on this device
// only (with the other left-panel notes), and never enters the text, the export or a submission. A chapter
// without a question takes no room: the first one is written from the chapter's "Više radnji" menu.
import { useRef, useState } from "react";
import { Dialog, TextArea } from "@ductura/ui";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { Foot } from "../shell/sample-parts";
import { parseTextMap, withText } from "./left-model";
import { leftHr } from "./messages.hr";
import { useDeviceValue, useEditorRead } from "./use-left";
import styles from "./ChapterQuestion.module.css";

const t = leftHr.chapterQuestion;

/** The dialog that writes the question of one chapter; saved empty, the question is removed. */
export function ChapterQuestionDialog({ workId, chapterId, onClose }: { workId: string; chapterId: string; onClose: () => void }) {
  const [questions, setQuestions] = useDeviceValue("chapter-question", workId, parseTextMap, {});
  const [draft, setDraft] = useState(questions[chapterId] ?? "");
  const field = useRef<HTMLTextAreaElement>(null);
  const save = () => { setQuestions(withText(questions, chapterId, draft.trim())); onClose(); };

  return (
    <Dialog open sheet title={t.label} onClose={onClose} initialFocus={field}>
      <TextArea ref={field} label={t.label} hint={t.hint} rows={3} value={draft} maxLength={2000}
        onChange={(e) => setDraft(e.currentTarget.value)} />
      <Foot cancel={t.cancel} onCancel={onClose} label={t.save} icon="Check" onPrimary={save} />
    </Dialog>
  );
}

export function ChapterQuestion({ workId, chapterId }: { workId: string; chapterId: string }) {
  const editor = useLocalEditor();
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const [questions] = useDeviceValue("chapter-question", workId, parseTextMap, {});
  const [open, setOpen] = useState(false);
  const question = questions[chapterId] ?? "";

  if (!question && !open) return null;
  return (
    <div className={styles.question} data-chapter-question="">
      {question ? (
        <button type="button" data-bare="" disabled={!live} aria-haspopup="dialog"
          aria-label={`${t.label}: ${question}. ${t.edit}`} onClick={() => setOpen(true)}>
          {question}
        </button>
      ) : null}
      {open ? <ChapterQuestionDialog workId={workId} chapterId={chapterId} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
