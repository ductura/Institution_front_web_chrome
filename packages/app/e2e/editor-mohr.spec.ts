// TEH-190: "Umetni, Mohrova kružnica" draws the circle, uploads the picture and writes the construction steps under it.
// Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme, settle } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const manuscript = structuredClone(FIXTURE_V4);
for (const node of manuscript.nodes) {
  if (node.type === "heading") node.level = 2;
  if (node.type === "image") {
    delete node.attachmentId;
    delete node.attachmentSha256;
    delete node.crop;
  }
}
const jcs = canonicalizeJcs(manuscript);

async function openWork(page: Page) {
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

// A real 1x1 PNG, made for this spec. The invented server answers the upload with the id and the hash of the bytes it got.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64",
);
const ATTACHMENT = "33333333-3333-4333-8333-333333333333";

async function serveImage(page: Page) {
  const posts: { path: string; bytes: Buffer }[] = [];
  let stored = PNG;
  await page.route("**/api/v1/student/assignments/*/attachments", (route) => {
    const request = route.request();
    const body = request.postDataJSON() as { imageBase64: string };
    stored = Buffer.from(body.imageBase64, "base64");
    posts.push({ path: new URL(request.url()).pathname, bytes: stored });
    return route.fulfill({ json: {
      attachmentId: ATTACHMENT, attachmentSha256: createHash("sha256").update(stored).digest("hex"),
      mediaType: "image/png", byteSize: stored.length, pixelWidth: 1, pixelHeight: 1, created: true,
    } });
  });
  await page.route("**/api/v1/work-attachments/*", (route) => route.fulfill({ json: {
    attachmentId: ATTACHMENT, attachmentSha256: createHash("sha256").update(stored).digest("hex"),
    imageBase64: stored.toString("base64"), mediaType: "image/png", byteSize: stored.length, pixelWidth: 1, pixelHeight: 1,
  } }));

  return posts;
}

for (const [width, scheme] of [[1440, "light"], [820, "dark"], [390, "light"]] as const) {
  test(`Mohr's circle goes into the work with its steps (${width} ${scheme})`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const editor = await openWork(page);
    await setTheme(page, scheme);
    const posts = await serveImage(page);
    await editor.locator("p").first().click();
    await clickBarTool(page, "insert", /^Umetni/u);
    await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Mohrova kružnica/u }).click();
    const dialog = page.getByRole("dialog", { name: "Mohrova kružnica", exact: true });
    await dialog.getByLabel("Normalno naprezanje σx").fill("80");
    await dialog.getByLabel("Normalno naprezanje σy").fill("20");
    await dialog.getByLabel("Posmično naprezanje τxy").fill("40");
    await expect(dialog.getByRole("listitem")).toHaveCount(7);
    await settle(page);
    const shots = process.env["SNIMKE"];
    if (shots) await page.screenshot({ path: `${shots}/mohr-${width}-${scheme}.png` });
    await axe(page, info, `mohr-${width}-${scheme}`);
    expect(posts).toHaveLength(0);
    await dialog.getByRole("button", { name: "Umetni u rad" }).click();
    await expect(dialog).toHaveCount(0);
    expect(posts).toHaveLength(1);
    expect(posts[0]!.bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
    await expect(editor).toContainText("Središte na osi σ: C = (σx + σy) / 2 = 50 MPa.");
    await expect(editor).toContainText("σ1 = C + R = 100 MPa, σ2 = C − R = 0 MPa.");
    await expect(editor.locator("figure[data-image]").filter({ hasText: "Mohrova kružnica" })).toHaveCount(1);
  });
}

test("a tool that cannot be fetched leaves the editor open", async ({ page }) => {
  const editor = await openWork(page);
  await editor.locator("p").first().click();
  await clickBarTool(page, "insert", /^Umetni/u);
  const item = page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Mohrova kružnica/u });
  await expect(item).toBeVisible();
  await page.route("**/_next/static/chunks/**", (route) => route.abort());
  await item.click();
  await expect(page.getByText("Alat se nije učitao. Pokušajte ponovno.")).toBeVisible();
  await expect(editor).toBeVisible();
});
