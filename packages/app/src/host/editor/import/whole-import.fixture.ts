// ED-POB-62: an invented Word file as the server prepares it, with one of each kind a confirmation used to leave out.
const id = (n: number) => `66666666-6666-4666-8666-6666666666${String(n).padStart(2, "0")}`;
const text = (value: string, ...marks: string[]) => ({ type: "text", text: value, marks: [...marks, "imported"] });

export const WHOLE_SOURCE = { id: id(90), type: "book", title: "Ogledna knjiga o čitanju" };
export const WHOLE_IMPORT_ID = "0b5c2a7e-3f1d-4c8e-9a6b-1d2e3f4a5b6c";
export const WHOLE_IDS = { first: id(1), table: id(2), image: id(3), formula: id(4), rule: id(5), last: id(6) };

/** `citations`: as the server answers when it was asked to keep them; otherwise they are text. */
export const wholeContentOf = (citations = false) => ({
  schemaVersion: 5,
  sources: citations ? [WHOLE_SOURCE] : [],
  nodes: [
    { type: "paragraph", id: id(1), layout: { tabStops: [{ position: 4536, align: "center" }] }, children: [
      text("Ogledni odlomak", "bold"), { type: "footnote", text: "Ogledna bilješka." }, { type: "hardBreak" }, text("novi redak"),
      ...(citations ? [{ type: "citation", sourceId: WHOLE_SOURCE.id }] : []),
    ] },
    { type: "table", id: id(2), rows: [["Razred", "Broj"], ["Prvi", "12"]], header: true, stripes: false, landscape: false },
    { type: "image", id: id(3), widthPercent: 40, align: "center", landscape: false, attachmentId: id(80), attachmentSha256: "e".repeat(64) },
    { type: "formula", id: id(4), tex: "a+b" },
    { type: "horizontalRule", id: id(5) },
    { type: "paragraph", id: id(6), children: [text("Ogledni kraj.")] },
  ],
});
const base = { manifestSha256: "c".repeat(64), source: "import", evidenceKind: "imported", fileFormat: "docx", traces: [], rawByteLength: 4, fileName: "rad.docx", formattingOmitted: [] };
/** The review stores no picture, so it has none in the content and counts it as left out. */
export const wholeReviewBody = (citations = false) => {
  const content = wholeContentOf(citations);
  return { ...base, importId: "77777777-7777-4777-8777-777777777777", omitted: [{ omittedKind: "image", count: 1 }], content: { ...content, nodes: content.nodes.filter(({ type }) => type !== "image") } };
};
export const wholeBody = (citations = false) => ({
  ...base, importId: WHOLE_IMPORT_ID, omitted: [] as { omittedKind: string; count: number }[], content: wholeContentOf(citations),
  comments: [{ nodeId: id(6), quote: "kraj", text: "Ogledni komentar.", shortened: false }], baseRevision: 1, expiresAt: "2026-11-25T12:00:00.000Z",
});
