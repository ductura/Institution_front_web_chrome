// NOVO-1: "Izreži" on a picture of the work. The sheet shows only the kept part, the change is one step that Ctrl+Z
// takes back, and the commit carries the crop. The manuscript and the picture are invented in this test.
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

/** 200 by 100 px: the left half red, the right half blue. */
function twoHalves(): Buffer {
  const crc = (bytes: Buffer) => {
    let c = ~0;
    for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const size = Buffer.alloc(4); size.writeUInt32BE(data.length);
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13); head.writeUInt32BE(200, 0); head.writeUInt32BE(100, 4); head[8] = 8; head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), ...Array.from({ length: 200 }, (_, x) => Buffer.from(x < 100 ? [200, 0, 0] : [0, 0, 200]))]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: 100 }, () => row)))), chunk("IEND", Buffer.alloc(0)),
  ]);
}
const png = twoHalves();
const imageHash = createHash("sha256").update(png).digest("hex");
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") { node.attachmentSha256 = imageHash; delete node.crop; }
}
const image = manuscript.nodes.find((node) => node.type === "image")!;
const jcs = canonicalizeJcs(manuscript);

/** The picture in the document of a commit (base64 of its canonical JSON). */
function savedImage(body: string | undefined): unknown {
  if (body === undefined) return null;
  const { document } = JSON.parse(body) as { document: string };
  const { nodes } = JSON.parse(Buffer.from(document, "base64").toString("utf8")) as typeof manuscript;
  return nodes.find((node) => node.type === "image");
}

for (const [width, height] of [[390, 844], [1280, 900]] as const) {
  test(`cutting a picture shows only the kept part and Ctrl+Z brings it back at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    const commits: string[] = [];
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === "/api/v1/evidence/commit") { commits.push(request.postData() ?? ""); return; }
      if (path === `/api/v1/work-attachments/${image.attachmentId}`) return route.fulfill({ json: {
        attachmentId: image.attachmentId, attachmentSha256: imageHash, imageBase64: png.toString("base64"),
        mediaType: "image/png", byteSize: png.length, pixelWidth: 200, pixelHeight: 100,
      } });
      const response = fake.answer("student", request.method(), path, request.postData());
      if (response === "hang") return;
      if (path !== "/api/v1/evidence/open") return route.fulfill(response);
      const result = JSON.parse(response.body ?? "{}");
      delete result.schemaVersion;
      return route.fulfill({ json: {
        ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        documentHash: createHash("sha256").update(jcs).digest("hex"),
        document: Buffer.from(jcs).toString("base64"),
      } });
    });
    await page.goto(`/aplikacija${work.path}`);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);

    const picture = editor.locator("[data-image] canvas");
    const frame = picture.locator("xpath=..");
    const ratio = () => frame.evaluate((node) => { const box = node.getBoundingClientRect(); return Math.round((box.width / box.height) * 100) / 100; });
    await expect(picture).toBeVisible();
    await expect.poll(ratio).toBe(2);
    await picture.scrollIntoViewIfNeeded();
    await picture.click();
    await page.getByRole("button", { name: "Izreži", exact: true }).click();

    const dialog = page.getByRole("dialog", { name: "Izreži sliku", exact: true });
    await expect(dialog.getByRole("img", { name: "Pregled slike za izrezivanje" })).toBeVisible();
    const left = dialog.getByRole("slider", { name: "Lijevo", exact: true });
    await left.focus();
    await page.keyboard.press("End");
    await expect(left).toHaveValue("45");
    await settle(page);
    expect((await new AxeBuilder({ page }).include("dialog[open]").analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await dialog.getByRole("button", { name: "Izreži", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    // 55 % of 200 px by 100 px is left.
    await expect.poll(ratio).toBe(1.1);
    // The saved document carries the crop; the attachment and its hash stay the whole picture's.
    await expect.poll(() => savedImage(commits.at(-1)), { timeout: 15_000 })
      .toMatchObject({ crop: { left: 45, right: 0, top: 0, bottom: 0 }, attachmentId: image.attachmentId, attachmentSha256: imageHash });
    await page.keyboard.press("Control+z");
    await expect.poll(ratio).toBe(2);
  });
}
