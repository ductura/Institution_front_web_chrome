// A work with one paragraph to make a list of, opened as the student.
import { createHash } from "node:crypto";
import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V5_SHA256 } from "../../../editor-core/src/document/document/revision-zero";
import { SCREENS } from "../a11y/screens";
import { skipGuide } from "./guide";
import { expect, type Page } from "./test";
import { generatedServer } from "../viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const paragraph = (n: number, text: string) => ({ type: "paragraph", id: id(n), children: [{ type: "text", text, marks: [] }] });

export async function openWork(page: Page) {
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [paragraph(1, "Ogledni popis koraka."), paragraph(2, "Prvi korak")] });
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
      ...result, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"),
      document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}
