import type { WordRange } from "@/client/submission";
import type { EditorWorkRead } from "@/components/editor/EditorPage.read";
import { workspaceFrame, type WorkspaceVariant } from "@/components/editor/workspace-variant";
import { handInOf, type Facts } from "../../teacher/n06/model";
import { workView } from "../../teacher/n06/work-view";

type Student = {
  role: "student";
  read: Extract<EditorWorkRead, { kind: "ready" | "unavailable" }>;
  wordRange: WordRange;
};

type Teacher = {
  role: "teacher";
  started: boolean;
  facts: Pick<Facts, "state" | "receipt" | "withheld">;
  stale: boolean;
  liveSubmitted: boolean;
  reader: Parameters<typeof workView>[3];
};

const views = {
  prazno: "start", puno: "draft", predano: "submission", greska: "unavailable",
} as const satisfies Record<WorkspaceVariant, string>;

export type StudentView = typeof views[WorkspaceVariant];
type StudentFrame = { view: StudentView; range: WordRange };
type TeacherFrame = { view: "start" | ReturnType<typeof workView>; visibleSubmissionId: string | null };

/**
 * Decide from a single set of facts after the route has checked access and notices.
 * A student submission selects a locked frame before the receipt read. The teacher
 * may read an older edition, but only a fresh, matching receipt identifies a return
 * target. Neither a view nor an identifier grants permission to write.
 */
export function openingView(input: Student): StudentFrame;
export function openingView(input: Teacher): TeacherFrame;
export function openingView(input: Student | Teacher): StudentFrame | TeacherFrame {
  if (input.role === "student") {
    const frame = workspaceFrame(input.read, undefined, { kind: "ready", wordRange: input.wordRange });
    return { view: views[frame.variant], range: frame.range };
  }

  if (!input.started) return { view: "start", visibleSubmissionId: null };
  const { facts, facts: { state, receipt }, reader, liveSubmitted, stale } = input;
  const view = workView(state, handInOf(facts)?.version, liveSubmitted, reader);
  const current = view === "submission" && !stale && receipt && reader.studioEdition === receipt.version;
  return { view, visibleSubmissionId: current ? receipt.submissionId ?? null : null };
}
