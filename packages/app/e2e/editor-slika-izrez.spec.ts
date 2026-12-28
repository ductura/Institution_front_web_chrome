// NOVO-1: "Izreži" on a picture of the work. The sheet shows only the kept part, the change is one step that Ctrl+Z
// takes back, and the commit carries the crop. The manuscript and the picture are invented in this test.
import type { Editor } from "@tiptap/core";
import type { Plugin } from "@tiptap/pm/state";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import AxeBuilder from "@axe-core/playwright";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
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


/** The picture in the document of a commit (base64 of its canonical JSON). */
function savedImage(body: string | undefined): unknown {
  if (body === undefined) return null;
  const { document } = JSON.parse(body) as { document: string };
  const { nodes } = JSON.parse(Buffer.from(document, "base64").toString("utf8")) as typeof manuscript;
  return nodes.find((node) => node.type === "image");
}

/** Opens the invented work with its picture; what the page commits goes to `commits`. */
async function openPicture(page: Page, commits: string[] = [], wrapTest?: 4 | 5 | "left" | "right") {
  const version = typeof wrapTest === "string" ? 5 : wrapTest ?? 4;
  const draft = structuredClone(manuscript);
  if (typeof wrapTest === "number") {
    // Put the existing paragraph after the image, without duplicating any block ids.
    const paragraph = draft.nodes.find((node) => node.type === "paragraph")!;
    draft.nodes.splice(draft.nodes.indexOf(paragraph), 1);
    draft.nodes.splice(draft.nodes.findIndex((node) => node.type === "image") + 1, 0, paragraph);
  }
  // The short final paragraph ends before the float, leaving the page filler beside the picture.
  const nodes = typeof wrapTest === "string" ? [
    { type: "paragraph", id: "cccccccc-1111-4444-8111-111111111111", children: [{ type: "text", text: "Prije slike.", marks: [] }] },
    { ...image, align: wrapTest, widthPercent: 60, wrap: true },
    { type: "paragraph", id: "cccccccc-2222-4444-8222-222222222222", children: [{ type: "text", text: "Poslije slike.", marks: [] }] },
  ] : draft.nodes;
  const jcs = canonicalizeJcs({ ...draft, nodes, schemaVersion: version });
  const fake = generatedServer("puno");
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
      ...result, workKind: "text", workSchemaVersion: version, revisionZeroHash: version === 5 ? REVISION_ZERO_V5_SHA256 : REVISION_ZERO_V4_SHA256,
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

for (const [width, height] of [[390, 844], [1280, 900]] as const) {
  test(`cutting a picture shows only the kept part and Ctrl+Z brings it back at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const commits: string[] = [];
    const editor = await openPicture(page, commits);

    const picture = editor.locator("[data-image] canvas");
    const frame = picture.locator("xpath=..");
    const ratio = () => frame.evaluate((node) => { const box = node.getBoundingClientRect(); return Math.round((box.width / box.height) * 100) / 100; });
    await expect(picture).toBeVisible();
    await expect.poll(ratio).toBe(2);
    await picture.scrollIntoViewIfNeeded();
    await picture.click();
    await page.getByRole("button", { name: "Izreži", exact: true }).click();

    // On the picture itself: an edge is dragged, or moved with the keyboard, and written only when applied.
    const left = editor.getByRole("slider", { name: "Lijevo", exact: true });
    const box = (await editor.locator("[data-image-crop]").boundingBox())!;
    const handle = (await left.boundingBox())!;
    const y = handle.y + handle.height / 2;
    await page.mouse.move(handle.x + handle.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(handle.x + handle.width / 2 + box.width / 4, y, { steps: 5 });
    await page.mouse.up();
    await expect(left).toHaveAttribute("aria-valuenow", "25");
    await left.focus();
    await page.keyboard.press("End");
    await expect(left).toHaveAttribute("aria-valuenow", "45");
    await settle(page);
    expect((await new AxeBuilder({ page }).include("[data-image-crop]").analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Primijeni izrez", exact: true }).click();
    await expect(editor.locator("[data-image-crop]")).toHaveCount(0);

    // 55 % of 200 px by 100 px is left.
    await expect.poll(ratio).toBe(1.1);
    // The saved document carries the crop; the attachment and its hash stay the whole picture's.
    await expect.poll(() => savedImage(commits.at(-1)), { timeout: 15_000 })
      .toMatchObject({ crop: { left: 45, right: 0, top: 0, bottom: 0 }, attachmentId: image.attachmentId, attachmentSha256: imageHash });
    await page.keyboard.press("Control+z");
    await expect.poll(ratio).toBe(2);
  });
}

test("the width handle is on the sheet only while the picture is chosen (ED-OKVIR-I-RUCICA)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const editor = await openPicture(page);
  const picture = editor.locator("[data-image] canvas");
  const handle = editor.locator("[data-image-resize]");
  const text = editor.locator("p").first();
  await expect(picture).toBeVisible();
  await text.click();
  await expect(handle).toBeHidden();

  // Another place on the screen: a second click on the same one would count as a double click.
  await picture.scrollIntoViewIfNeeded();
  await picture.click({ position: { x: 20, y: 20 } });
  await expect(handle).toBeVisible();
  // By keyboard: the focus keeps the handle, and a new width keeps the picture chosen.
  await handle.focus();
  const before = Number(await handle.getAttribute("aria-valuenow"));
  await page.keyboard.press("ArrowLeft");
  await expect(handle).toHaveAttribute("aria-valuenow", String(before - 1));
  await expect(handle).toBeVisible();

  await text.click();
  await expect(handle).toBeHidden();
});

for (const [kind, width] of [["mouse", 1440], ["touch", 390], ["touch", 768]] as const) {
  test.describe(`the width handle dragged by ${kind} at ${width}px`, () => {
    test.use({ viewport: { width, height: 900 }, ...(kind === "touch" ? { hasTouch: true, isMobile: true } : {}) });

    test("two drags in a row: the picture stays chosen and the handle stays on it", async ({ page }) => {
      const editor = await openPicture(page);
      const picture = editor.locator("[data-image]").getByRole("img");
      const handle = editor.locator("[data-image-resize]");
      await picture.scrollIntoViewIfNeeded();
      if (kind === "touch") await picture.tap(); else await picture.click();
      await expect(handle).toBeVisible();
      const touch = kind === "touch" ? await page.context().newCDPSession(page) : null;
      const drag = async (by: number) => {
        await handle.scrollIntoViewIfNeeded();
        const box = (await handle.boundingBox())!;
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        if (!touch) {
          await page.mouse.move(x, y);
          await page.mouse.down();
          await page.mouse.move(x + by, y, { steps: 5 });
          await page.mouse.up();
          return;
        }
        // A real touch, so the browser places its own caret and mouse events after it as on a phone.
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        // A finger rests before it moves: long enough for the browser to take it for a long press.
        await page.waitForTimeout(700);
        for (const part of [0.25, 0.5, 0.75, 1]) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + by * part, y }] });
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      };
      const now = async () => Number(await handle.getAttribute("aria-valuenow"));
      let before = await now();
      for (const by of [-30, -20]) {
        await drag(by);
        await expect.poll(now).toBeLessThan(before);
        before = await now();
        // The late mouse and selection events of the gesture have passed.
        await page.waitForTimeout(400);
        await expect(handle).toBeVisible();
        expect(await now()).toBe(before);
      }
      // The selection is the picture itself, not only the focus on the handle.
      await handle.evaluate((element) => { (element as HTMLElement).blur(); });
      await expect(handle).toBeVisible();
      // A click in the text still lets the picture go.
      await editor.locator("p").first().click();
      await expect(handle).toBeHidden();
    });
  });
}

for (const [side, label] of [["left", "Lijevo"], ["right", "Desno"]] as const) {
  test(`last wrapped picture on the ${side} stays clickable beside the empty paper`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const editor = await openPicture(page, [], side);
    const figure = editor.locator("figure[data-image]");
    const picture = figure.locator("canvas");
    await expect(figure).toHaveCSS("float", side);
    const end = page.locator(".editor-surface .ProseMirror + [data-end]");
    await expect(end).toBeVisible();
    await expect(picture).toBeVisible();
    await picture.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await expect.poll(() => picture.evaluate(el => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
    })).toBe(true);
    await picture.click();
    await expect(figure.locator("[data-image-resize]")).toBeVisible();
    // Pagination replaces the end filler as the picture settles. Read all three boxes
    // in the same layout, retrying only while a box is absent.
    let geometry: { left: number; right: number; y: number; endY: number } | null = null;
    await expect.poll(async () => {
      geometry = await editor.evaluate(el => {
        const paper = el.getBoundingClientRect();
        const box = el.querySelector("figure[data-image] canvas")?.getBoundingClientRect();
        const filler = el.nextElementSibling;
        const tail = filler?.matches("[data-end]") ? filler.getBoundingClientRect() : null;
        if (!paper.width || !paper.height || !box?.width || !box.height || !tail?.width || !tail.height) return null;
        return { left: paper.left, right: paper.right, y: box.top + box.height / 2, endY: tail.top };
      });
      return geometry;
    }).not.toBeNull();
    const { left, right, y, endY } = geometry!;
    expect(endY).toBeLessThan(y);
    await page.mouse.click(side === "left" ? right - 20 : left + 20, y);
    await page.keyboard.type(" Kraj");
    await expect(editor.locator("p").last()).toHaveText("Poslije slike. Kraj");
  });

  test(`v5 keeps text beside a picture on the ${side} and below it on a phone`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const commits: string[] = [];
    const editor = await openPicture(page, commits, 5);
    const figure = editor.locator("figure[data-image]");
    const picture = figure.locator("canvas");
    await picture.click();
    await page.getByRole("button", { name: "Položaj slike", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Položaj slike" });
    await dialog.getByRole("checkbox", { name: "Tekst uz sliku" }).check();
    const apply = dialog.getByRole("button", { name: "Primijeni raspored" });
    await expect(apply).toBeDisabled();
    await dialog.getByRole("button", { name: label, exact: true }).click();
    await apply.click();
    await expect(figure).toHaveCSS("float", side);
    const firstLine = () => figure.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el.nextElementSibling!);
      const line = range.getClientRects()[0]!;
      const box = el.getBoundingClientRect();
      if (line.top >= box.bottom) return "below";
      return line.left >= box.right ? "left" : line.right <= box.left ? "right" : "overlap";
    });
    await expect.poll(firstLine).toBe(side);
    await expect.poll(() => savedImage(commits.at(-1)), { timeout: 15_000 })
      .toMatchObject({ align: side, widthPercent: 60, wrap: true });
    await page.setViewportSize({ width: 400, height: 844 });
    await expect(figure).toHaveCSS("float", "none");
    await expect.poll(firstLine).toBe("below");
    await expect.poll(() => figure.evaluate(el => Math.abs(el.clientWidth - el.nextElementSibling!.clientWidth))).toBeLessThanOrEqual(1);
    await picture.click();
    const handle = figure.locator("[data-image-resize]");
    await expect(handle).toHaveAttribute("aria-valuenow", "60");
    await expect(handle).toHaveAttribute("aria-valuemax", "70");
    await handle.press("End");
    await expect(handle).toHaveAttribute("aria-valuenow", "70");
    await picture.click();
    await page.keyboard.press("Control+z");
    await expect(handle).toHaveAttribute("aria-valuenow", "60");
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(figure).toHaveCSS("float", side);
    await picture.click();
    await page.keyboard.press("Control+z");
    await expect(figure).not.toHaveAttribute("data-wrap");
    await expect(figure).toHaveCSS("float", "none");
  });
}

test("v4 still offers a preview only and never adds a wrap field", async ({ page }) => {
  const commits: string[] = [];
  const editor = await openPicture(page, commits, 4);
  await editor.locator("[data-image] canvas").click();
  await page.getByRole("button", { name: "Položaj slike", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Položaj slike" });
  await dialog.getByRole("checkbox", { name: "Pregled teksta uz sliku" }).check();
  await expect(dialog.getByRole("button", { name: "Primijeni položaj i širinu" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Lijevo", exact: true }).click();
  await expect(dialog.getByText(/Omatanje je samo za pregled/)).toBeVisible();
  await dialog.getByRole("button", { name: "Primijeni položaj i širinu" }).click();
  await expect.poll(() => savedImage(commits.at(-1)), { timeout: 15_000 }).toMatchObject({ align: "left" });
  expect(savedImage(commits.at(-1))).not.toHaveProperty("wrap");
});

test("a refused v5 wrap leaves the layout dialog open and the picture unchanged", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const commits: string[] = [];
  const editor = await openPicture(page, commits, 5);
  // Use the page's ProseMirror instance. A second copy could generate an already registered plugin key.
  const filter = await editor.evaluateHandle((dom) => {
    const instance = (dom as HTMLElement & { editor: Editor }).editor;
    const Filter = instance.state.plugins[0]!.constructor as typeof Plugin;
    const stats = { refused: 0 };
    instance.registerPlugin(new Filter({
      filterTransaction(tr) {
        if (!tr.docChanged) return true;
        stats.refused += 1;
        return false;
      },
    }));
    return stats;
  });
  const figure = editor.locator("figure[data-image]");
  await figure.locator("canvas").click();
  await page.getByRole("button", { name: "Položaj slike", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Položaj slike" });
  await dialog.getByRole("checkbox", { name: "Tekst uz sliku" }).check();
  await dialog.getByRole("button", { name: "Lijevo", exact: true }).click();
  const apply = dialog.getByRole("button", { name: "Primijeni raspored" });
  await apply.click();
  expect(await filter.evaluate((stats) => stats.refused)).toBe(1);
  await filter.dispose();
  await expect(dialog).toContainText("Odabir se promijenio. Ponovno odaberite sliku.");
  await expect(apply).toBeDisabled();
  await expect(figure).toHaveCSS("float", "none");
  expect(commits).toEqual([]);
});
