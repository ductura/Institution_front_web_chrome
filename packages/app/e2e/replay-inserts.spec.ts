// A picture, a chart and a formula put into the work are named in the list of changes with their recorded values, and the
// sheet draws the picture or says that it cannot. The record and every text in it are invented.
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";

import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema, v5Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { REVISION_ZERO_V5_JCS } from "../../editor-core/src/document/document/revision-zero";
import { canonicalToTiptapV5 } from "../../editor-core/src/editor/interop-v4";
import type { Page } from "@playwright/test";

import { axe, setTheme } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const add = (type: string, n: number, attrs: object, text?: string): V4Edit => (state) =>
  state.tr.insert(state.doc.content.size, v4Schema.nodes[type]!.create({ nodeId: id(n), ...attrs }, text ? v4Schema.text(text) : undefined));

/** A small invented bar chart: three dark columns on white, as PNG bytes. */
function barChartPng(width = 240, height = 120): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height, 0xff);
  for (let y = 0; y < height; y++) {
    rows[y * (width * 3 + 1)] = 0;
    for (let x = 0; x < width; x++) {
      const column = [[30, 40], [100, 80], [170, 60]].some(([left, tall]) => x >= left! && x < left! + 40 && y >= height - tall!);
      if (column) rows.fill(0x55, y * (width * 3 + 1) + 1 + x * 3, y * (width * 3 + 1) + 4 + x * 3);
    }
  }
  const crc = (bytes: Buffer) => {
    let value = 0xffffffff;
    for (const byte of bytes) {
      value ^= byte;
      for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
    }
    return (value ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

const png = barChartPng();
const sha = createHash("sha256").update(png).digest("hex");
const picture = { attachmentId: id(90), attachmentSha256: sha, widthPercent: 60, align: "center", landscape: false, title: "Slika 1. Tlocrt vrta", source: "Izvor: izrada autora" };
const serveFile = (page: Page, attachment: number) => page.route("**/api/v1/work-attachments/*", (route) => route.request().url().endsWith(id(attachment))
  ? route.fulfill({ json: { attachmentId: id(attachment), attachmentSha256: sha, imageBase64: png.toString("base64"), mediaType: "image/png", byteSize: png.length, pixelWidth: 240, pixelHeight: 120 } })
  : route.fulfill({ status: 404, json: { error: "not_found" } }));

for (const role of ["student", "teacher"] as const) {
  test(`${role}: an inserted picture and formula are named with what was recorded`, async ({ page }, info) => {
    const built = await buildRecordV4([[add("paragraph", 1, {}, "Vrt ima četiri gredice."), add("image", 2, picture), add("formula", 3, { tex: "P = a \\cdot b" })]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 3,
      record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
    await serveFile(page, 90);
    const open = async (width: number) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const dialog = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" }).getByRole("button", { name: /^(Natrag|Zatvori)/ }).first();
      if (await dialog.isVisible().catch(() => false)) await dialog.click();
      await page.getByRole("button", { name: /Reproduciraj cijeli rad/ }).first().click();
    };
    await open(1440);
    const replay = page.locator("[data-rp-window]");
    const track = replay.getByLabel("Položaj u zapisu");
    await track.press("End");
    await expect(track).toHaveAttribute("aria-valuetext", /dodana formula/i);
    await expect(replay.locator("code", { hasText: "P = a \\cdot b" }).first()).toBeVisible();
    // The editor's figure: the picture, then its caption with one number, then the source.
    const figure = replay.locator("figure[data-image]").first();
    await figure.scrollIntoViewIfNeeded();
    await expect(figure.getByRole("img", { name: "Slika 1. Tlocrt vrta" })).toBeVisible();
    await expect(figure.locator("figcaption")).toHaveText("Slika 1. Tlocrt vrta");
    await expect(figure.locator("small")).toHaveText("Izvor: izrada autora");
    await expect(replay.locator(".katex").first()).toBeVisible();
    await track.press("ArrowLeft");
    await expect(track).toHaveAttribute("aria-valuetext", /dodana slika/i);
    await axe(page, info, "umetak");
    if (role === "teacher" && process.env.SNIMKE) {
      for (const theme of ["light", "dark"] as const) {
        for (const width of [1440, 820, 390]) {
          await open(width);
          await setTheme(page, theme);
          await track.press("End");
          await figure.scrollIntoViewIfNeeded();
          await expect(figure.getByRole("img", { name: "Slika 1. Tlocrt vrta" })).toBeVisible();
          await expect(replay.locator(".katex").first()).toBeVisible();
          await page.screenshot({ path: `${process.env.SNIMKE}/umetak-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
        }
      }
    }
  });
}

const table = canonicalToTiptapV5({ schemaVersion: 5, sources: [], nodes: [{ type: "table", id: id(11), header: true, stripes: false, landscape: false,
  rows: [["Grad", "Broj"], ["Rijeka", "2"], ["Osijek", "3"]] }] } as never) as { content: object[] };
const addTable: V4Edit = (state) => state.tr.insert(state.doc.content.size, v5Schema.nodeFromJSON(table.content[0]!));
const addChart = (n: number, attachment: number, title: string): V4Edit => (state) =>
  state.tr.insert(state.doc.content.size, v5Schema.nodes.image!.create({ nodeId: id(n), attachmentId: id(attachment), attachmentSha256: sha,
    widthPercent: 80, align: "center", landscape: false, title, source: "Izvor: izrada autora prema Tablici 1",
    chartSource: { tableId: id(11), kind: "bar", tableSha256: "0".repeat(64) } }));

for (const role of ["student", "teacher"] as const) {
  test(`${role}: an inserted chart is drawn, and a picture without its file says so`, async ({ page }, info) => {
    const paragraph: V4Edit = (state) => state.tr.insert(state.doc.content.size,
      v5Schema.nodes.paragraph!.create({ nodeId: id(10) }, v5Schema.text("Gradovi u uzorku.")));
    const built = await buildRecordV4([[paragraph, addTable, addChart(12, 91, "Gradovi"), addChart(13, 92, "Bez datoteke")]], { version: 5 });
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 4,
      record: { startDocument: REVISION_ZERO_V5_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
    await serveFile(page, 91);
    const replay = page.locator("[data-rp-window]");
    const track = replay.getByLabel("Položaj u zapisu");
    for (const theme of ["light", "dark"] as const) {
      for (const width of process.env.SNIMKE && role === "teacher" ? [1440, 820, 390] : [1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        const dialog = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" }).getByRole("button", { name: /^(Natrag|Zatvori)/ }).first();
        if (await dialog.isVisible().catch(() => false)) await dialog.click();
        await page.getByRole("button", { name: /Reproduciraj cijeli rad/ }).first().click();
        await setTheme(page, theme);
        await track.press("End");
        const name = `${width}-${theme === "light" ? "svijetla" : "tamna"}`;
        const missing = replay.getByText("Slika se trenutno ne može prikazati.").first();
        await missing.scrollIntoViewIfNeeded();
        await expect(missing).toBeVisible();
        if (process.env.SNIMKE && role === "teacher") await page.screenshot({ path: `${process.env.SNIMKE}/bez-datoteke-${name}.png` });
        await track.press("ArrowLeft");
        await expect(track).toHaveAttribute("aria-valuetext", /dodan grafikon/i);
        const chart = replay.getByRole("img", { name: "Gradovi" });
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toBeVisible();
        await expect(replay.getByText("Zapis slike upućuje na tablicu.").first()).toBeAttached();
        if (process.env.SNIMKE && role === "teacher") await page.screenshot({ path: `${process.env.SNIMKE}/graf-${name}.png` });
        if (width === 1440) await axe(page, info, `graf-${theme}`);
      }
    }
  });
}
