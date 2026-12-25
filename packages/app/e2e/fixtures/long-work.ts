// A work of several pages, as a replay record and as the document the editor opens: the same text on both sheets.
// Invented filler text only.
import { createHash } from "node:crypto";

import { REVISION_ZERO_V4_SHA256 } from "../../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { tiptapToCanonicalV4 } from "../../../editor-core/src/editor/interop-v4";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import { SCREENS } from "../a11y/screens";
import { generatedServer } from "../viz/server";
import { skipGuide } from "./guide";
import { me } from "./me";
import type { ReplayFixture } from "./replay-annotations";
import { expect, type Page } from "./test";

const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const WORDS = "ogledni gradski vrtovi okupljaju susjede koji zajedno uređuju male zelene površine i dogovaraju pravila".split(" ");
/** `count` words of filler, different for every paragraph, so a line of one is never a line of another. */
export const filler = (count: number, seed: number) => {
  let at = seed;
  const words = Array.from({ length: count }, () => WORDS[(at = (at * 7 + 11 + seed) % 101) % WORDS.length]!);
  return `Odlomak ${seed} ${words.join(" ")}.`;
};

const block = (type: string, n: number, text: string, attrs: object = {}): V4Edit => (state) =>
  state.tr.insert(state.doc.content.size, v4Schema.nodes[type]!.create({ nodeId: id(n), ...attrs }, v4Schema.text(text)));

const table = (n: number, attrs: object): V4Edit => (state) => state.tr.insert(state.doc.content.size, v4Schema.nodes.table!.create({ nodeId: id(n), stripes: false, landscape: false, ...attrs }));
/** A table with a title and a source, and one with neither. */
const TABLES = [
  table(30, { title: "Obilježja triju oglednih vrtova", source: "ogledni podaci", header: true, rows: [["Vrt", "Površina", "Godina"], ["Prvi", "120", "2019"], ["Drugi", "80", "2021"]] }),
  table(31, { header: false, rows: [["Ogledna ćelija s dužim tekstom", "1"], ["Kratka", "2"]] }),
];

/** Two chapters over four A4 pages: long paragraphs, a list, a quote, subheadings and a footnote; with `tables`, two tables among them. */
export async function longWork({ tables = false } = {}) {
  const built = await buildRecordV4([
    [block("heading", 1, "Uvod", { level: 2 }), ...[2, 3, 4, 5].map((n) => block("paragraph", n, filler(130, n)))],
    [block("heading", 6, "Razrada", { level: 2 }), block("heading", 7, "Prva cjelina", { level: 3 }), ...[8, 9, 10].map((n) => block("paragraph", n, filler(170, n))),
      ...[11, 12, 13].map((n) => block("bulletItem", n, filler(9, n))), block("quote", 14, filler(28, 14)),
      ...[15, 16, 17].map((n) => block("paragraph", n, filler(150, n))), ...(tables ? TABLES : []), ...(tables ? [block("paragraph", 32, filler(150, 32))] : [])],
    [(state) => state.tr.insert(state.doc.content.size - 1, v4Schema.nodes.footnote!.create({ text: "Ogledna bilješka." })),
      block("paragraph", 18, "Završni ogledni odlomak.  Dva razmaka.")],
  ]);
  const doc = built.ends.at(-1)!;
  const canonical = tiptapToCanonicalV4(doc.toJSON());
  if (!canonical.ok) throw new Error("fixture: " + JSON.stringify(canonical.errors));
  const text = canonicalizeJcs(canonical.doc);
  // `total` only picks the paste and gap answers of the other fixtures; this record has neither.
  const replay: ReplayFixture = { workId: V4_DOCUMENT_ID, total: 0, record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
  return { replay, document: Buffer.from(text) };
}

const work = SCREENS.find(({ name }) => name === "student: rad")!;

/** Opens the student's editor on the given document. */
export async function openInEditor(page: Page, document: Buffer) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/me") return route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "d".repeat(64), sessionTag: "f".repeat(64) }) });
    if (path.endsWith("/format-rules") || path.includes("assignment-format-rules")) return route.fallback();
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: { ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(document).digest("hex"), document: document.toString("base64") } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}
