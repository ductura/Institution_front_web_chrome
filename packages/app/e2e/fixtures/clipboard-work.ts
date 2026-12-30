// A work of the fourth form (it has a table) opened over an invented server, for the specs that paste into it from the
// real clipboard. Every commit is answered with a signed receipt, and a reload opens what the last commit brought.
import { createHash } from "node:crypto";
import type { BrowserContext } from "@playwright/test";

import { FIXTURE_V4 } from "../../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../../editor-core/src/document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../../../editor-core/src/document/forensics/evidence-replay-v2";
import { canonicalizeJcs, type JcsJsonValue } from "../../../editor-core/src/document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../../../editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import { generatedDefaults } from "./contract-api";
import { skipGuide } from "./guide";
import { me } from "./me";
import { signedCommits } from "./signed-commits";
import { expect, type Page } from "./test";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");

type Seen = { source: string; external?: string; json: string; path: string };

/** What Word puts on the clipboard for two paragraphs with bold, italic and red. */
export const WORD_HTML = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta name=Generator content="Microsoft Word 15"></head><body>
<p class=MsoNormal><b>Prvi podebljani</b> <span style='color:red;mso-bidi-font-size:12.0pt'>odlomak</span> mlina</p><p class=MsoNormal>Drugi <i>kosi</i> odlomak</p></body></html>`;
/** The same two paragraphs as a page puts them there. */
export const WEB_HTML = `<h2>Prvi podebljani <a href="https://primjer.hr/">odlomak</a> mlina</h2><ul><li>Drugi <em>kosi</em> odlomak</li></ul>`;
export const LINES = ["Prvi podebljani odlomak mlina", "Drugi kosi odlomak"] as const;

export async function putOnClipboard(page: Page, text: string, html?: string) {
  await page.evaluate(([plain, rich]) => {
    const blob = (type: string, value: string) => new Blob([value], { type });
    return navigator.clipboard.write([new ClipboardItem({ "text/plain": blob("text/plain", plain),
      ...(rich === undefined ? {} : { "text/html": blob("text/html", rich) }) })]);
  }, [text, html] as const);
}

/** `nodes`: the text of a work of the fifth form, opened instead of the shared one. */
export async function openClipboardWork(page: Page, context: BrowserContext, nodes?: readonly unknown[], extendedDueAt?: string) {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "b".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f", name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o mjesnim knjižnicama", dueAt: "2099-12-15T22:59:00.000Z", extendedDueAt, noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } }));

  const manuscript = structuredClone(FIXTURE_V4);
  for (const node of manuscript.nodes) {
    if (node.type !== "image") continue;
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
  const initial = (nodes ? { schemaVersion: 5, sources: [], nodes } : manuscript) as unknown as JcsJsonValue;
  const bytes = Buffer.from(canonicalizeJcs(initial));
  const { schemaVersion: _, ...answer } = JSON.parse(String(generatedDefaults().operation("POST", "/api/v1/evidence/open")!.answer!.body)) as Record<string, unknown>;
  const opened: Record<string, unknown> = { ...answer, documentId: "5b0c2f1e-7a3d-4c9b-8e2f-1a6d4b9c0e11",
    currentRevision: 1, headSegmentHash: "1".repeat(64), lastSequenceTo: 2, lastSignedAt: "2026-11-15T09:00:00.000Z",
    workKind: "text", workSchemaVersion: nodes ? 5 : 4, revisionZeroHash: nodes ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256, documentHash: sha256(bytes), document: bytes.toString("base64") };
  const seen: Seen[] = [];
  const segments: unknown[] = [];
  let sent: { document?: string; clientTransactionId: string; segments: string[] } | null = null;
  page.on("request", (request) => { if (request.url().includes("/api/v1/evidence/commit")) sent = request.postDataJSON(); });
  await signedCommits(page, opened, (revision, events, path) => {
    for (const event of events) seen.push({ source: event.source, external: event.pasteExternal, json: JSON.stringify(event.steps), path });
    if (sent) segments.push(JSON.parse(Buffer.from(sent.segments[0]!, "base64").toString("utf8")));
    if (!sent?.document) return;
    Object.assign(opened, { currentRevision: revision, headSegmentHash: sent.clientTransactionId.replace(/^seg-/u, ""),
      lastSequenceTo: events.at(-1)!.sequence, lastSignedAt: "2026-11-15T10:00:00.000Z",
      document: sent.document, documentHash: sha256(Buffer.from(sent.document, "base64")) });
  });

  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const open = async () => {
    await page.goto(`/aplikacija/student/radni-prostor/${ID}`);
    await expect(editor).toBeVisible({ timeout: 60_000 });
    await skipGuide(page);
  };
  await open();
  return {
    editor, seen,
    /** The document as the server last took it. */
    stored: () => Buffer.from(String(opened.document), "base64").toString("utf8"),
    /** Everything the server took, replayed from the opened text as the server does it: the text it ends with, or why not. */
    replayed: async () => {
      const replay = await replayEvidenceSegmentsV2(initial, segments as Parameters<typeof replayEvidenceSegmentsV2>[1], createBrowserAcademicReplayer(nodes ? 5 : 4));
      return replay.ok ? replay.canonicalDocument : JSON.stringify(replay);
    },
    /** The last line of the text, where Control+End goes too. */
    toEnd: async () => { await editor.locator(":scope > p").last().click(); await page.keyboard.press("Control+End"); },
    reopen: open,
  };
}
