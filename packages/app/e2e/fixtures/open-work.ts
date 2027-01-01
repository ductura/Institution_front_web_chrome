// The work of the signed-in student with a chapter heading, the given paragraphs and, when rows are given, one table.
import { createHash } from "node:crypto";
import type { Page } from "@playwright/test";
import { FIXTURE_V4 } from "../../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "../a11y/screens";
import { generatedServer } from "../viz/server";
import { skipGuide } from "./guide";
import { expect } from "./test";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

export async function openWork(page: Page, paragraphs: readonly string[], table?: { title: string; rows: string[][] }): Promise<void> {
  const manuscript = structuredClone(FIXTURE_V4);
  const heading = manuscript.nodes.find((node) => node.type === "heading")!;
  const { merges: _merges, cellFills: _fills, ...cells } = manuscript.nodes.find((node) => node.type === "table")!;
  manuscript.nodes = [
    heading,
    ...paragraphs.map((text, i) => ({
      type: "paragraph" as const, id: `00000000-0000-4000-8000-${String(900 + i).padStart(12, "0")}` as typeof heading.id, children: [{ type: "text" as const, text, marks: [] }],
    })),
    ...(table ? [{ ...cells, ...table }] : []),
  ];
  const jcs = canonicalizeJcs({ ...manuscript, schemaVersion: 4 });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}
