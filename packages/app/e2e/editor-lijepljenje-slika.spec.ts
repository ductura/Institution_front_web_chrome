// ED-T1: what reaches the student editor from outside. Text pasted from Word and from a web page arrives with its
// structure kept (paragraphs, heading, bold, link, bullet items) and without the program's junk (mso classes, styles,
// scripts, conditional comments); "Umetni, Slika" uploads a picture through the attachment route and puts an image
// node into the text. The source labels of a paste are asserted in izvor-unosa-napadi.spec.ts and the file import in
// import.spec.ts, so they are not repeated here. Every value is invented; evidence/open is answered with the shared v4
// fixture as in editor-table-bar.spec.ts, and the attachment routes (the shared fake server has none) are answered here.
import { writeFile } from "node:fs/promises";
import { openClipboardWork } from "./fixtures/clipboard-work";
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

// What Word puts on the clipboard: a conditional comment, a style block, mso classes and styles, o:p tags, a fragment marker.
const WORD_HTML = `<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta name="Generator" content="Microsoft Word 15">
<!--[if gte mso 9]><xml><o:OfficeDocumentSettings>WordJunkSettingZeta</o:OfficeDocumentSettings></xml><![endif]-->
<style>p.MsoNormal { margin: 0cm; mso-style-name: WordJunkStyleEta; }</style></head><body lang="HR" style="tab-interval:35.4pt">
<!--StartFragment--><p class="MsoNormal" style="margin-bottom:8.0pt;line-height:107%;font-family:Calibri"><span lang="HR" style="font-size:12.0pt;mso-ansi-language:HR">Sintetični mlinar je mljeo <b style="mso-bold-italic:yes"><span style="font-size:12.0pt">tučenu pšenicu</span></b> svako jutro.<o:p></o:p></span></p>
<p class="MsoNormal" style="mso-margin-top-alt:auto"><span style="font-size:12.0pt">Drugi ogledni odlomak o brašnu.<o:p>&nbsp;</o:p></span></p><!--EndFragment--></body></html>`;
const WORD_PLAIN = "Sintetični mlinar je mljeo tučenu pšenicu svako jutro.\r\nDrugi ogledni odlomak o brašnu.";

const WEB_HTML = `<div><h2 id="x" class="entry-title" onclick="alert(1)">Ogledni naslov s weba</h2>
<p class="lead">Prvi ogledni odlomak s <a href="https://primjer.test/izvor" target="_blank" onclick="alert(2)">sintetičnom poveznicom</a> u sredini.</p>
<script>window.__webJunk = 1;</script>
<ul><li>Prva sintetična stavka</li><li>Druga sintetična stavka</li></ul></div>`;
const WEB_PLAIN = "Ogledni naslov s weba\nPrvi ogledni odlomak s sintetičnom poveznicom u sredini.\nPrva sintetična stavka\nDruga sintetična stavka";

test.use({ viewport: { width: 1440, height: 900 } });

test("a paste from Word keeps its paragraphs and bold and drops the Word junk", async ({ page }) => {
  const editor = await openWork(page);
  const html = WORD_HTML;
  // Its own line, so the first Word paragraph does not join the rich first line of the fixture.
  await pasteAtStart(page, editor, html, WORD_PLAIN, true);

  const first = editor.locator("p", { hasText: "Sintetični mlinar je mljeo" });
  await expect(first).toHaveCount(1);
  await expect(first).toContainText("svako jutro.");
  // The two Word paragraphs are two blocks of the text, and the bold run stays bold.
  await expect(editor.locator("p", { hasText: "Drugi ogledni odlomak o brašnu." })).toHaveCount(1);
  await expect(first.locator("strong, b").filter({ hasText: "tučenu pšenicu" })).toHaveCount(1);

  // Nothing of the program's markup survives: no class, style or Word text anywhere in the pasted blocks.
  const markup = await editor.innerHTML();
  const text = (await editor.textContent()) ?? "";
  for (const junk of ["WordJunkSettingZeta", "WordJunkStyleEta", "MsoNormal", "StartFragment", "Microsoft Word"]) {
    expect(text, junk).not.toContain(junk);
    expect(markup, junk).not.toContain(junk);
  }
  expect(markup).not.toMatch(/mso-|o:p|font-family:Calibri|line-height:107%/u);
  // The paste crosses two blocks, so "Zalijepljeno. Što je ovo?" is not offered (it asks only about one block).
  await expect(page.locator("[data-paste-what]")).toHaveCount(0);
  // Writing goes on behind the pasted text, not at the start of the next paragraph.
  await page.keyboard.type(" Nastavak");
  await expect(editor.locator("p", { hasText: "Drugi ogledni odlomak o brašnu." })).toContainText(/brašnu\.\s*Nastavak$/u);
});

// ED-LIJEPLJENJE-TABLICA-GUBI-TEKST: only the first table of such a paste arrived and the rest was lost without a word.
test("a paste from Word with text around two tables keeps every paragraph and both tables in their places", async ({ page }) => {
  const editor = await openWork(page);
  const table = (cells: string[][]) => `<table class="MsoTableGrid" border="1">${cells.map((row) =>
    `<tr>${row.map((cell) => `<td style="border:solid windowtext 1.0pt"><p class="MsoNormal">${cell}<o:p></o:p></p></td>`).join("")}</tr>`).join("")}</table>`;
  const html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body><!--StartFragment--><p class="MsoNormal">Ogledni uvod.</p>${
    table([["Ogledni grad", "Broj"], ["Sintetograd", "17"]])}<p class="MsoNormal">Ogledna sredina.</p>${
    table([["Godina", "Udio"], ["2031.", "8 %"]])}<p class="MsoNormal">Ogledni kraj.</p><!--EndFragment--></body></html>`;
  const tables = await editor.locator("table").count();
  await pasteAtStart(page, editor, html, "Ogledni uvod.\r\nOgledni grad\tBroj", true);

  await expect(editor.locator("table")).toHaveCount(tables + 2);
  const text = (await editor.innerText()).replace(/\s+/gu, " ");
  const places = ["Ogledni uvod.", "Sintetograd", "Ogledna sredina.", "2031.", "Ogledni kraj."].map((part) => text.indexOf(part));
  expect(Math.min(...places)).toBeGreaterThanOrEqual(0);
  expect(places).toEqual([...places].sort((a, b) => a - b));
  expect(await editor.innerHTML()).not.toMatch(/Mso|mso-|o:p|windowtext/u);

  await page.keyboard.press("Control+z");
  await expect(editor.locator("table")).toHaveCount(tables);
  await expect(editor).not.toContainText("Ogledna sredina.");
});

test("a paste of a few words from Word in one block asks what it is, and stays when asked to", async ({ page }) => {
  const editor = await openWork(page);
  await pasteAtStart(
    page, editor,
    `<!--StartFragment--><span class="MsoNormal" style="font-size:12.0pt;mso-ansi-language:HR"> jedan ogledni mlin stoji<o:p></o:p></span><!--EndFragment-->`,
    " jedan ogledni mlin stoji",
  );
  await expect(editor.locator("p").first()).toContainText("jedan ogledni mlin stoji");
  const ask = page.getByRole("group", { name: "Zalijepljeno. Što je ovo?" });
  await expect(ask).toBeVisible();
  await ask.getByRole("button", { name: /^Ostavi u tekstu/u }).click();
  await expect(ask).toHaveCount(0);
  await expect(editor.locator("p").first()).toContainText("jedan ogledni mlin stoji");
  expect(await editor.innerHTML()).not.toMatch(/MsoNormal|mso-/u);
});

test("a paste from a web page keeps the heading, the link and the bullet items and drops scripts and handlers", async ({ page }) => {
  const editor = await openWork(page);
  await pasteAtStart(page, editor, WEB_HTML, WEB_PLAIN, true);

  await expect(editor.getByRole("heading", { name: "Ogledni naslov s weba" })).toHaveCount(1);
  const paragraph = editor.locator("p", { hasText: "Prvi ogledni odlomak s" });
  await expect(paragraph).toHaveCount(1);
  const link = paragraph.locator('a[href="https://primjer.test/izvor"]');
  await expect(link).toHaveText("sintetičnom poveznicom");
  // A list item of the page becomes a bullet item of the text (a flat block, not a wrapper).
  const items = editor.locator('[data-block="bullet-item"]');
  await expect(items.filter({ hasText: "Prva sintetična stavka" })).toHaveCount(1);
  await expect(items.filter({ hasText: "Druga sintetična stavka" })).toHaveCount(1);

  const markup = await editor.innerHTML();
  expect(markup).not.toMatch(/onclick|<script|__webJunk|entry-title|class="lead"/u);
  expect(await page.evaluate(() => (window as unknown as { __webJunk?: number }).__webJunk)).toBeUndefined();
});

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

test("Umetni, Slika uploads the picture and puts an image into the text", async ({ page }) => {
  const editor = await openWork(page);
  const posts = await serveImage(page);
  const figures = editor.locator("figure[data-image]");
  const before = await figures.count();
  await editor.locator("p").first().click();
  await page.locator('[data-editor-chrome] button[data-tool="insert"]').click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Slika\b/u }).click();
  await (await chooser).setFiles({ name: "izmisljena-slika.png", mimeType: "image/png", buffer: PNG });
  // ED-OGL-21: the picture is sent only after "Umetni" in the "Umetni sliku" window; alternative text is not offered (the server refuses it).
  const dialog = page.getByRole("dialog", { name: "Umetni sliku", exact: true });
  await expect(dialog.getByLabel("Alternativni tekst")).toHaveCount(0);
  expect(posts).toHaveLength(0);
  await dialog.getByLabel("Opis i izvor ispod slike").fill("Ogledni opis slike");
  await dialog.getByRole("button", { name: "Umetni", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  await expect(page.locator("[data-image-message]")).toHaveText("Slika je umetnuta.");
  await expect(figures).toHaveCount(before + 1);
  await expect(figures.filter({ hasText: "Ogledni opis slike" })).toHaveCount(1);
  // The picture is drawn from the stored bytes (the existing figure of the fixture has no attachment, so it stays empty).
  await expect(figures.locator('canvas[role="img"]:not([hidden])')).toHaveCount(1);
  expect(posts).toHaveLength(1);
  expect(posts[0]!.path).toMatch(/^\/api\/v1\/student\/assignments\/[^/]+\/attachments$/u);
  expect(posts[0]!.bytes.subarray(1, 4).toString("latin1")).toBe("PNG");
});

/** ED-POB-92: a clipboard as Word leaves it: the page names its pictures by a path on the disk, the RTF holds the bytes of those it can. */
async function pasteWord(page: Page, editor: ReturnType<Page["locator"]>, body: string, pictures: readonly Buffer[]) {
  await editor.locator("p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  const rtf = `{\\rtf1\\ansi ${pictures.map((bytes) =>
    `{\\*\\shppict{\\pict{\\*\\picprop}\\picw26\\pich26\\pngblip\\bliptag1{\\*\\blipuid 0a}${bytes.toString("hex")}}}{\\nonshppict{\\pict\\wmetafile8 0102}}`).join("\\par ")}}`;
  await editor.evaluate((el, [html, rich]) => {
    const data = new DataTransfer();
    data.setData("text/html", html!);
    data.setData("text/plain", "Tekst iz Worda");
    data.setData("text/rtf", rich!);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, [body, rtf]);
}
const wordPicture = (alt = "") => `<p class="MsoNormal"><img src="file:///C:/Temp/clip_image001.png"${alt ? ` alt="${alt}"` : ""}></p>`;

/** Answers an upload as the server does, while `state.online`. */
async function serveUploads(page: Page, state: { online: boolean; posts: number }) {
  let stored = PNG;
  await page.route("**/api/v1/student/assignments/*/attachments", (route) => {
    if (!state.online) return route.abort("internetdisconnected");
    state.posts += 1;
    stored = Buffer.from((route.request().postDataJSON() as { imageBase64: string }).imageBase64, "base64");
    return route.fulfill({ json: {
      attachmentId: ATTACHMENT, attachmentSha256: createHash("sha256").update(stored).digest("hex"),
      mediaType: "image/png", byteSize: stored.length, pixelWidth: 1, pixelHeight: 1, created: true,
    } });
  });
  await page.route("**/api/v1/work-attachments/*", (route) => route.fulfill({ json: {
    attachmentId: ATTACHMENT, attachmentSha256: createHash("sha256").update(stored).digest("hex"),
    imageBase64: stored.toString("base64"), mediaType: "image/png", byteSize: stored.length, pixelWidth: 1, pixelHeight: 1,
  } }));
}

test("a picture that comes with a paste from Word takes its place, without a network too, and is undone by itself", async ({ page }) => {
  const editor = await openWork(page);
  const state = { online: false, posts: 0 };
  await serveUploads(page, state);
  const figures = editor.locator("figure[data-image]");
  const before = await figures.count();
  await pasteWord(page, editor, `<p class="MsoNormal">Ogledni uvod u graf.</p>${wordPicture("Ogledni graf")}<p class="MsoNormal">Ogledni nastavak.</p>`, [PNG]);

  const offer = page.locator("[data-paste-images]");
  await expect(offer).toContainText("Slika „Ogledni graf” nije stigla iz Worda.");
  await expect(page.getByText("Slika se nije mogla učitati. Pokušajte ponovno.")).toBeVisible();
  await expect(editor).toContainText("[Slika nije umetnuta – Ogledni graf]");
  await expect(editor).toContainText("Ogledni nastavak.");

  state.online = true;
  await offer.getByRole("button", { name: "Pokušaj ponovno" }).click();
  await expect(figures).toHaveCount(before + 1);
  await expect(editor).not.toContainText("[Slika nije umetnuta");
  await expect(offer).toHaveCount(0);
  await expect(editor.locator('p:has-text("Ogledni uvod u graf.") + figure[data-image], p:has-text("Ogledni uvod u graf.") + * figure[data-image]')).toHaveCount(1);
  expect(state.posts).toBe(1);

  await editor.focus();
  await page.keyboard.press("Control+z");
  await expect(figures).toHaveCount(before);
  await expect(editor).toContainText("[Slika nije umetnuta – Ogledni graf]");
  await expect(editor).toContainText("Ogledni nastavak.");
  await page.keyboard.press("Control+Shift+z");
  await expect(figures).toHaveCount(before + 1);
});

test("a picture Word keeps to itself is asked for by its caption and put in its place", async ({ page }) => {
  const editor = await openWork(page);
  await serveUploads(page, { online: true, posts: 0 });
  const figures = editor.locator("figure[data-image]");
  const before = await figures.count();
  await pasteWord(page, editor, `<p class="MsoNormal">Ogledni uvod u graf.</p>${wordPicture()}<p class="MsoCaption">Slika 1. Ogledno kretanje cijena</p>`, []);
  const offer = page.locator("[data-paste-images]");
  await expect(offer).toContainText("„Slika 1. Ogledno kretanje cijena” nije stigla iz Worda.");
  const chooser = page.waitForEvent("filechooser");
  await offer.getByRole("button", { name: "Odaberi sliku…" }).click();
  await (await chooser).setFiles({ name: "izmisljena-slika.png", mimeType: "image/png", buffer: PNG });
  const dialog = page.getByRole("dialog", { name: "Umetni sliku", exact: true });
  await expect(dialog.getByRole("textbox")).toHaveValue("Ogledno kretanje cijena");
  await dialog.getByRole("button", { name: "Umetni", exact: true }).click();
  await expect(figures).toHaveCount(before + 1);
  await expect(page.getByText("Slika je umetnuta na svoje mjesto.")).toBeVisible();
  await expect(editor).not.toContainText("[Slika nije umetnuta");
  // Word's caption is the picture's title now, not a second line under it.
  await expect(figures.filter({ hasText: "Ogledno kretanje cijena" })).toHaveCount(1);
  await expect(editor.locator("p", { hasText: "Ogledno kretanje cijena" })).toHaveCount(0);
  await editor.focus();
  await page.keyboard.press("Control+z");
  await expect(editor.locator("p", { hasText: "Slika 1. Ogledno kretanje cijena" })).toHaveCount(1);
});

test("a Word picture inside a cell keeps its marker and explains where a picture can be added", async ({ page }) => {
  const editor = await openWork(page);
  const state = { online: true, posts: 0 };
  await serveUploads(page, state);
  const before = await editor.locator("table").count();
  const html = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body><!--StartFragment-->
    <p class="MsoNormal">Ogledna tablica.</p>
    <table class="MsoTableGrid"><tr><td>Opis</td><td>Prilog</td></tr>
    <tr><td>Mlin</td><td>${wordPicture("Kotač mlina")}</td></tr></table>
    <p class="MsoNormal">Nastavak.</p><!--EndFragment--></body></html>`;
  await pasteWord(page, editor, html, [PNG]);
  await expect(editor.locator("table")).toHaveCount(before + 1);
  const hint = page.getByText(/^U ćeliji je ostala oznaka slike/u);
  await expect(hint).toBeVisible();
  await expect(editor.locator("td").filter({ hasText: "[Slika nije umetnuta – Kotač mlina]" })).toHaveCount(1);
  await expect(page.locator("[data-paste-images]")).toHaveCount(0);
  expect(state.posts).toBe(0);
  await page.keyboard.press("Control+z");
  await expect(hint).toHaveCount(0);
  await expect(editor.locator("table")).toHaveCount(before);
});

for (const source of ["paste", "drop"] as const) {
  test(`ED-POB-91: a trusted picture ${source} stays one recorded insertion through replay and undo`, async ({ page, context }, info) => {
    test.slow();
    const { editor, stored, replayed, seen } = await openClipboardWork(page, context);
    const posts = await serveImage(page);
    const initial = stored();
    const paragraph = editor.locator("p").first();
    await paragraph.click();
    await page.keyboard.press("End");
    if (source === "paste") {
      await page.evaluate(async (data) => {
        const image = new Blob([Uint8Array.from(atob(data), c => c.charCodeAt(0))], { type: "image/png" });
        await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
      }, PNG.toString("base64"));
      await page.keyboard.press("Control+v");
    } else {
      const file = info.outputPath("uzorak.png");
      await writeFile(file, PNG);
      const box = (await paragraph.boundingBox())!;
      const session = await context.newCDPSession(page);
      try {
        for (const type of ["dragEnter", "dragOver", "drop"] as const) {
          await session.send("Input.dispatchDragEvent", { type, x: box.x + 2, y: box.y + box.height / 2,
            data: { items: [], files: [file], dragOperationsMask: 1 } });
        }
      } finally { await session.detach(); }
    }
    const dialog = page.getByRole("dialog", { name: "Umetni sliku", exact: true });
    await expect(dialog).toBeVisible();
    expect(posts).toHaveLength(0);
    await dialog.getByRole("button", { name: "Umetni", exact: true }).click();
    await expect(page.locator("[data-image-message]")).toHaveText("Slika je umetnuta.");
    expect(posts).toHaveLength(1);
    await expect.poll(() => seen.map(event => event.source), { timeout: 30_000 }).toEqual([source]);
    expect(seen[0]!.json).toContain(ATTACHMENT);
    expect(stored()).toContain(ATTACHMENT);
    // The caret was at the end, but the file was dropped at the beginning.
    const { nodes } = JSON.parse(stored()) as { nodes: { type: string; attachmentId?: string }[] };
    const position = nodes.findIndex(node => node.attachmentId === ATTACHMENT);
    const first = nodes.findIndex(node => node.type === "paragraph");
    expect(position).toBe(first + (source === "paste" ? 1 : -1));
    expect(seen[0]!.external).toBe(source === "paste" ? "other" : undefined);
    expect(await replayed()).toBe(stored());
    await page.keyboard.press("Control+z");
    await expect.poll(() => seen.map(event => event.source), { timeout: 30_000 }).toEqual([source, "unattributed"]);
    expect(stored()).toBe(initial);
    expect(await replayed()).toBe(initial);
  });
}
