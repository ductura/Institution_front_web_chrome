import { buildRecordV4, type V4RecordedEdit, V4_START_JCS } from "./replay-record-v4.fixture";

// Six labelled recorder inputs, separate from the five ordinary works. These
// check the recorded source and replay, not classification of browser gestures.
export const inputs = [
  ["paste", "Plavi brod ⚓"],
  ["cut", "Plavi brod"],
  ["drop", "Plavi brod plovi"],
  ["composition", "Plavi brod plovi u luku"],
  ["system-replacement", "Plavi brod plovi u luku."],
  ["citation-form", "Plavi brod plovi u luku. (Ogled, 2026)"],
] as const;

export async function goldenInputs() {
  const plans = inputs.map(([source, expected], index): V4RecordedEdit[] => [{
    source,
    edit: (state) => {
      const end = state.doc.content.size - 1;
      const previous = inputs[index - 1]?.[1] ?? "";
      if (source === "cut") return state.tr.delete(end - " ⚓".length, end);
      if (source === "system-replacement") return state.tr.insertText("luku.", end - 4, end);
      return state.tr.insertText(expected.slice(previous.length), end);
    },
  }]);
  const { segments, head } = await buildRecordV4(plans, { documentId: "ogled-nacina-unosa" });
  return { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} };
}
