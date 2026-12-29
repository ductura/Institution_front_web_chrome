import { expect, it } from "vitest";
import { summaryNotes, pasteNoteIds } from "../../../shared/work-review/summary-notes.fixture";
import { marksOf } from "../../event-dispute/model";
import { summaryEventId } from "./model";

it("keeps the same event keys and per-event order as the work review", () => {
  const paste = summaryEventId("pastes", 7);
  expect(summaryNotes.map((n) => n.eventId)).toEqual([paste, summaryEventId("sessions", 1), summaryEventId("gaps", 0), paste]);
  expect(marksOf(summaryNotes, paste).map((m) => m.id)).toEqual(pasteNoteIds);
});
