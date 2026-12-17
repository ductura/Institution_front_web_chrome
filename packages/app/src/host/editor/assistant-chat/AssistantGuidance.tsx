"use client";

// ED-OGL-5 (sample `assistPane`, in its order): the Uputa nastavnika box, the note, the box of the chapter under the cursor and the guidance rows (glyph, name, chevron; the sample has no second line).
// Only what our data supports is shown: a row appears when the work has something behind it, the box of the teacher
// only when the assignment carries instructions. The rows open the matching view of the Pregled group.
import type { Editor } from "@tiptap/core";

import { Entry, InfoBox, Note } from "../../../../../../src/components/editor/panels/parts";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { readReviewDoc } from "../../../../../../src/components/editor/review/model";
import { assistHr } from "../assist/messages.hr";
import { roleOf } from "../assist/advice";
import { helpDocumentOf } from "../left/chapter-help";
import { useChapterScope } from "../comments/chapter-scope";
import { instructionsOf, useAssignmentNotice } from "../assistant-rules/assistant-rules";
import { holePositions } from "../praznine/holes";
import { frequentWords, outlineRows, WHOLE } from "../right/pregled-model";
import { requestPregledView, type PregledView } from "../right/pregled-view";
import { guidanceHr as t } from "./guidance.messages.hr";
import { assistantHeadHr } from "./head.messages.hr";

type Counts = { readonly paragraphs: number; readonly terms: number; readonly holes: number; readonly chapters: ReturnType<typeof helpDocumentOf>["chapters"] };
const EMPTY: Counts = { paragraphs: 0, terms: 0, holes: 0, chapters: [] };

function countsOf(editor: Editor): Counts {
  const doc = readReviewDoc(editor.state.doc);
  return {
    paragraphs: outlineRows(doc, WHOLE).length,
    terms: frequentWords(doc, WHOLE).length,
    holes: holePositions(editor.state.doc).length,
    chapters: helpDocumentOf(editor.getJSON()).chapters,
  };
}

const sameCounts = (a: Counts, b: Counts) =>
  a.paragraphs === b.paragraphs && a.terms === b.terms && a.holes === b.holes && a.chapters.length === b.chapters.length
  && a.chapters.every((c, i) => c.id === b.chapters[i]!.id && c.title === b.chapters[i]!.title);

const open = (view: PregledView) => { requestPanel("review"); requestPregledView(view); };

export function AssistantGuidance({ editor, assignmentId }: { editor: Editor | null; assignmentId: string }) {
  const instructions = instructionsOf(useAssignmentNotice(assignmentId));
  const counts = useEditorRead(editor, countsOf, EMPTY, sameCounts);
  const scope = useChapterScope(editor);
  const name = scope?.title.replace(/^\d+\.\s*/, "") ?? null;
  const chapter = name === null ? null : counts.chapters.find((c) => c.title === name) ?? null;
  const advice = chapter ? assistHr.rec[roleOf(counts.chapters, chapter.id, {})]?.[0] ?? null : null;
  return (
    <>
      {instructions && <InfoBox title={t.instructions}>{instructions}</InfoBox>}
      <Note>{assistantHeadHr.note}</Note>
      {chapter && advice && <InfoBox title={`${chapter.number} ${chapter.title}`.trim()}>{advice}</InfoBox>}
      {counts.paragraphs > 0 && <Entry icon="ScanText" title={t.outline} data-entry="outline" onClick={() => open("nacrt")} />}
      {counts.terms > 0 && <Entry icon="WholeWord" title={t.terms} data-entry="terms" onClick={() => open("pojmovnik")} />}
      {counts.paragraphs > 0 && <Entry icon="ChartNoAxesColumn" title={t.shape} data-entry="shape" onClick={() => open("oblik")} />}
      {counts.holes > 0 && <Entry icon="SquarePen" title={t.holes} data-entry="holes" onClick={() => open("provjere")} />}
    </>
  );
}
