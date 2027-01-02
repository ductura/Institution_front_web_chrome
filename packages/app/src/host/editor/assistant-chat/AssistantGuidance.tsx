"use client";

// ED-OGL-5 (sample `assistPane`, in its order): the Uputa nastavnika box, the note, the box of the chapter under the cursor
// and the ten guidance rows of the sample, always shown (glyph, name, chevron; the sample has no second line).
// Each row opens what the sample opens, in the sample's modal style: the text overviews, the sentence-length view, the
// voice panel, the writing guidance, the notes, the defence preparation and the writing timer.
import { useState } from "react";
import type { Editor } from "@tiptap/core";

import { useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { Group, InfoBox, Note } from "../../../../../../src/components/editor/panels/parts";
import { requestDialog } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestOglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";
import { instructionsOf, useAssignmentNotice } from "../assistant-rules/assistant-rules";
import { useChapterScope } from "../comments/chapter-scope";
import { ReadAloudDialog } from "../read-aloud/ReadAloudDialog";
import { askablePurposes, summaryOnlyOf } from "./assistant-chat";
import { CounterexampleEntry } from "./CounterexampleDialog";
import { GuidanceEntry, type GuidanceGlyph } from "./GuidanceEntry";
import { promptFor } from "./defense-prompts";
import { guidanceHr as t } from "./guidance.messages.hr";
import { assistantHeadHr } from "./head.messages.hr";
import { lazyDialog } from "../../lazy-part";

// Loaded apart from the editor: drawn only once it is opened.
const DefenseDialog = lazyDialog(() => import("./DefenseDialog").then((m) => m.DefenseDialog), true);

type RowId = "outline" | "seams" | "terms" | "shape" | "readAloud" | "helpWriting" | "holes" | "notes" | "defense" | "timer";

/** The first five look at the student's own text, the rest help with the writing. The sample's row order and glyphs (tools.js `cmds`, workspace.js `assistPane`). */
export const GUIDANCE_ROWS: readonly { readonly id: RowId; readonly icon: GuidanceGlyph }[] = [
  { id: "outline", icon: "ScanText" },
  { id: "seams", icon: "Waypoints" },
  { id: "terms", icon: "WholeWord" },
  { id: "shape", icon: "ChartNoAxesColumn" },
  { id: "readAloud", icon: "Volume2" },
  { id: "helpWriting", icon: "Lightbulb" },
  { id: "holes", icon: "SquarePen" },
  { id: "notes", icon: "NotebookPen" },
  { id: "defense", icon: "Speech" },
  { id: "timer", icon: "Timer" },
];

export function AssistantGuidance({ editor, assignmentId }: { editor: Editor | null; assignmentId: string }) {
  const notice = useAssignmentNotice(assignmentId);
  const instructions = instructionsOf(notice);
  const signedOut = useLocalSignedOutIfAny();
  const view = notice?.kind === "available" ? notice.view : null;
  // EF-36 is a local exercise, with no separate AI purpose. Follow the assistant's published permissions.
  const canPractice = !signedOut && view?.assignmentId === assignmentId.toLowerCase() &&
    (view.aiPolicy === "partially_allowed" || view.aiPolicy === "encouraged") &&
    !summaryOnlyOf(view) && Array.isArray(view.aiPurposes) && askablePurposes(view.aiPurposes).length > 0;
  const scope = useChapterScope(editor);
  const [dialog, setDialog] = useState<"voice" | "defense" | null>(null);
  const name = scope?.title.replace(/^\d+\.\s*/, "") ?? null;

  const run: Record<RowId, () => void> = {
    outline: () => requestOglView("outline"),
    seams: () => requestOglView("seams"),
    terms: () => requestOglView("terms"),
    shape: () => requestDialog("shape"),
    readAloud: () => setDialog("voice"),
    helpWriting: () => requestOglView("helpWriting"),
    holes: () => requestOglView("holes"),
    notes: () => requestDialog("notes"),
    defense: () => setDialog("defense"),
    timer: () => requestDialog("timer"),
  };

  return (
    <>
      {instructions && <InfoBox title={t.instructions}>{instructions}</InfoBox>}
      <Note>{assistantHeadHr.note}</Note>
      <InfoBox title={name ?? t.noChapter}>{promptFor(name)}</InfoBox>
      {([[t.groupText, GUIDANCE_ROWS.slice(0, 5)], [t.groupWriting, GUIDANCE_ROWS.slice(5)]] as const).map(([title, rows]) => <Group key={title} title={title}>
        {rows.map((row) => <GuidanceEntry key={row.id} id={row.id} icon={row.icon} title={t[row.id]} onClick={run[row.id]} />)}
        {title === t.groupWriting && canPractice && <CounterexampleEntry key={assignmentId} />}
      </Group>)}
      {editor && dialog === "voice" && <ReadAloudDialog open editor={editor} onClose={() => setDialog(null)} />}
      {editor && dialog === "defense" && <DefenseDialog editor={editor} assignmentId={assignmentId} onClose={() => setDialog(null)} />}
    </>
  );
}
