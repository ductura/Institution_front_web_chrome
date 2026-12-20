// Synthetic v4 work and clipboard. Reuse the editor-lijepljenje-slika fixture flow.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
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

/** Puts the caret at the end of the first paragraph, then pastes a clipboard of the given kinds as one synthetic paste event. */
/** With `ownLine`, the paste lands in a new empty line, so its first block keeps its own kind instead of joining the line. */
async function pasteAtStart(page: Page, editor: ReturnType<Page["locator"]>, html: string, plain: string, ownLine = false) {
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  if (ownLine) await page.keyboard.press("Enter");
  await editor.evaluate((el, [htmlText, plainText]) => {
    const data = new DataTransfer();
    data.setData("text/html", htmlText!);
    data.setData("text/plain", plainText!);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, [html, plain]);
}

test.use({ hasTouch: true, isMobile: true });
for(const [width,height] of [[320,568],[390,844]] as const) {
  test(`Word mobile paste, rotate, undo and redo at ${width}`, async ({page})=>{
    await page.setViewportSize({width,height});
    const editor=await openWork(page);
    const before=await editor.innerText();
    const html='<p class="MsoNormal">Početak<img alt="Graf" src="file:///ogledni-graf.png">Kraj</p>';
    const expected='Početak[Slika nije umetnuta – Graf]Kraj';
    await pasteAtStart(page,editor,html,'PočetakKraj');
    await expect(editor).toContainText(expected);
    for(const viewport of [{width:height,height:width},{width,height}]) {
      await page.setViewportSize(viewport);
      await expect(editor).toContainText(expected);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth+1)).toBe(true);
    }
    await editor.focus();
    await page.keyboard.press('Control+z');
    await expect.poll(()=>editor.innerText()).toBe(before);
    await page.keyboard.press('Control+Shift+z');
    await expect(editor).toContainText(expected);
    expect((await editor.innerText()).split(expected)).toHaveLength(2);
  });
}
