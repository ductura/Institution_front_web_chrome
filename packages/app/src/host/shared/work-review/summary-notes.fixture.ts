// Invented ordered wire keys for both role-specific tests. No role imports.
export const summaryNotes = ["pastes/7", "sessions/1", "gaps/0", "pastes/7"].map((eventId, i) => ({
  id: String(i), eventId, kind: i === 3 ? "supplement" as const : "dispute" as const,
  text: String(i), createdWindow: "2026-11-11T10:00:00.000Z",
}));
export const pasteNoteIds = ["0", "3"];
