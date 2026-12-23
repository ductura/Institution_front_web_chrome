// WEB-PRILOG-CRTEZ-VERZIJE: the picture of a drawing is really drawn under the page's own policy (img-src 'self',
// style-src 'self'). An <img> with a data: address passes in jsdom and stays empty here. All data is invented.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { test } from "./fixtures/test";
import { otvori } from "./viz/otvori";

const RED = [200, 30, 40] as const;
const SIZE = { width: 24, height: 16 };

/** A one-colour opaque PNG, written out here so that its size, digest and pixels are known. */
function png(): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(SIZE.width, 0);
  header.writeUInt32BE(SIZE.height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits, RGB
  const row = Buffer.concat([Buffer.from([0]), ...Array.from({ length: SIZE.width }, () => Buffer.from(RED))]);
  const rows = Buffer.concat(Array.from({ length: SIZE.height }, () => row));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const PICTURE = png();
const FILE = Buffer.from("izmisljeni crtez");
const sha = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");
const VERSION = {
  versionId: "44444444-4444-4444-8444-444444444441", version: 1, summary: null, authorId: "55555555-5555-4555-8555-555555555555", createdAt: "2026-11-01T10:00:00.000Z",
  file: { fileName: "tlocrt-prizemlja.dwg", mediaType: "image/vnd.dwg", byteSize: FILE.length, sha256: sha(FILE) },
  preview: { mediaType: "image/png", byteSize: PICTURE.length, sha256: sha(PICTURE), sameAsFile: false },
};
const DRAWING = { drawingId: "33333333-3333-4333-8333-333333333333", title: "Tlocrt prizemlja", createdAt: "2026-11-01T10:00:00.000Z", versions: [VERSION] };

async function serve(page: Page, picture: Buffer): Promise<void> {
  const headers = { "cache-control": "no-store" };
  await page.route(/\/drawings$/, (route) => route.fulfill({ status: 200, headers, json: { drawings: [DRAWING] } }));
  await page.route(/\/work-drawing-versions\/[^/]+\/preview$/, (route) => route.fulfill({ status: 200, headers, json: { drawingId: DRAWING.drawingId, version: VERSION, previewBase64: picture.toString("base64") } }));
}

/** Opens the "Crteži" window of the student's work; returns what the policy refuses from then on. */
async function openWindow(page: Page, mock: () => Promise<void>): Promise<string[]> {
  const refused: string[] = [];
  await otvori(page, SCREENS.find((s) => s.name === "student: rad")!, "puno");
  await mock();
  await skipGuide(page);
  const tab = page.getByRole("tab", { name: /^Rad/ });
  if (!(await tab.isVisible())) await page.locator('[data-side-toggle="right"]:visible, [data-student-dock=""] [data-dock="mentor"]:visible').first().click();
  await tab.click();
  await page.locator("[data-work-drawings]").scrollIntoViewIfNeeded();
  await page.getByRole("button", { name: /^Crteži/ }).click();
  page.on("console", (message) => { if (/Content Security Policy/i.test(message.text())) refused.push(message.text()); });
  await expect(page.getByRole("dialog", { name: "Crteži" })).toBeVisible();
  return refused;
}

async function openPicture(page: Page, picture: Buffer): Promise<string[]> {
  const refused = await openWindow(page, () => serve(page, picture));
  await page.getByRole("dialog", { name: "Crteži" }).getByRole("button", { name: "Prikaži sliku" }).first().click();
  return refused;
}

test("the picture of a drawing is drawn under the page's policy", async ({ page }) => {
  const refused = await openPicture(page, PICTURE);
  const picture = page.getByRole("dialog", { name: "Crteži" }).getByRole("img", { name: "Prikaz crteža Tlocrt prizemlja, verzija 1" });
  await expect(picture).toBeVisible();
  // What the reader sees, whichever element shows it: the middle of the picture has the colour of the file.
  const pixel = await picture.evaluate((el) => {
    const copy = document.createElement("canvas");
    copy.width = copy.height = 1;
    const context = copy.getContext("2d")!;
    const source = el as HTMLCanvasElement | HTMLImageElement;
    const [w, h] = source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];
    if (w > 0) context.drawImage(source, w / 2, h / 2, 1, 1, 0, 0, 1, 1);
    return { size: [w, h], rgba: [...context.getImageData(0, 0, 1, 1).data] };
  });
  expect(refused).toEqual([]);
  expect(pixel).toEqual({ size: [SIZE.width, SIZE.height], rgba: [...RED, 255] });
  await page.getByRole("button", { name: "Sakrij sliku" }).click();
  await expect(picture).toHaveCount(0);
});

test("a picture that does not match its digest is not shown", async ({ page }) => {
  const other = Buffer.from(PICTURE);
  other[other.length - 1]! ^= 1;
  await openPicture(page, other);
  const dialog = page.getByRole("dialog", { name: "Crteži" });
  await expect(dialog.getByText("Prikaz nije dostupan u pregledniku. Preuzmite izvornik.")).toBeVisible();
  await expect(dialog.getByRole("img", { name: /Prikaz crteža/ })).toHaveCount(0);
});

// Somebody else's SVG never enters the page, and a PDF has no picture: both offer the original, and the preview is not even asked for.
for (const mediaType of ["image/svg+xml", "application/pdf"]) {
  test(`a drawing with a preview of ${mediaType} offers the original`, async ({ page }) => {
    const version = { ...VERSION, preview: { ...VERSION.preview, mediaType } };
    let asked = 0;
    const refused = await openWindow(page, async () => {
      await serve(page, PICTURE);
      const headers = { "cache-control": "no-store" };
      await page.route(/\/drawings$/, (route) => route.fulfill({ status: 200, headers, json: { drawings: [{ ...DRAWING, versions: [version] }] } }));
      await page.route(/\/work-drawing-versions\/[^/]+\/preview$/, (route) => { asked += 1; return route.abort(); });
      await page.route(/\/work-drawing-versions\/[^/]+\/file$/, (route) => route.fulfill({ status: 200, headers, json: { drawingId: DRAWING.drawingId, version, contentBase64: FILE.toString("base64") } }));
    });
    const dialog = page.getByRole("dialog", { name: "Crteži" });
    await expect(dialog.getByText("Prikaz nije dostupan u pregledniku. Preuzmite izvornik.").first()).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Prikaži sliku" })).toHaveCount(0);
    const saved = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Preuzmi izvornik" }).first().click();
    const download = await saved;
    expect(download.suggestedFilename()).toBe("tlocrt-prizemlja.dwg");
    expect(readFileSync(await download.path())).toEqual(FILE);
    expect(asked).toBe(0);
    expect(refused).toEqual([]);
  });
}
