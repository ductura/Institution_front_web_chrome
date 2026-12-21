import { expect, it } from "vitest";
import { editorWorkRead } from "@/components/editor/EditorPage.read";
import { workspaceFrame } from "@/components/editor/workspace-variant";
import { openingView } from "./opening-view";

const assignmentId = "a1";
const row = { id: assignmentId, title: "Rad", noticeFirst: false, dueAt: "2099-12-01T10:00:00Z" };

it.each(["not_started", "in_progress", "submitted", "unknown", null])(
  "matches the student frame for work state %s before the separate receipt read", (workState) => {
    const read = editorWorkRead(assignmentId,
      { ok: true, status: 200, body: { courses: [{ name: "Kolegij", assignments: [row] }] } },
      workState === null ? { ok: false, status: 0 }
        : { ok: true, status: 200, body: { assignments: [{ assignmentId, workState }] } },
      { refusals: true });
    if (read.kind !== "ready" && read.kind !== "unavailable") throw new Error(read.kind);
    const frame = workspaceFrame(read, undefined, { kind: "ready", wordRange: null });
    const views = { puno: "draft", prazno: "start", predano: "submission", greska: "unavailable" };
    expect(openingView({ role: "student", read, wordRange: null })).toEqual({ view: views[frame.variant], range: frame.range });
  },
);
