// ED-POB-11: a passage copied from a Google document, a Word page or a web page keeps the look it has. The page's CSP
// (style-src 'self') leaves `style` of the clipboard unapplied, so only the production build with a real Ctrl+V shows it.
// Invented texts and the shared invented server.
import { createHash } from "node:crypto";

import type { Page } from "@playwright/test";

import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";

import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

// The shared v4 manuscript, without the picture's file, which the invented server does not hold.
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
const jcsV5 = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
  { type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001", children: [{ type: "text", text: "Ogledni rad.", marks: [] }] },
] });

/** The work open: the v1 sheet the shared server gives, or a v4 or v5 one. */
async function openSheet(page: Page, version: 1 | 4 | 5 = 1, underline = true) {
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    if (new URL(request.url()).pathname === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    if (response === "hang") return;
    if (version === 1 || new URL(request.url()).pathname !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    // The service's word that this work may have underline.
    return route.fulfill({ headers: underline ? { "ductura-underline": "v4" } : {}, json: {
      ...result, workKind: "text", workSchemaVersion: version, revisionZeroHash: version === 4 ? REVISION_ZERO_V4_SHA256 : REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(version === 4 ? jcs : jcsV5).digest("hex"), document: Buffer.from(version === 4 ? jcs : jcsV5).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  return sheet;
}

async function paste(page: Page, html: string, text: string) {
  await page.evaluate(async ([markup, plain]) => {
    await navigator.clipboard.write([new ClipboardItem({
      "text/html": new Blob([markup!], { type: "text/html" }),
      "text/plain": new Blob([plain!], { type: "text/plain" }),
    })]);
  }, [html, text]);
  await page.keyboard.press("Control+V");
}

/** The pieces of the sheet that begin with `mark`, each with the elements around it that give it a look. */
const looks = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first().evaluate((root) => {
  const found: Record<string, string> = {};
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const word = /g(obicno|podebljano|kurziv|podcrtano|precrtano|gore|dolje|oboje)/u.exec(node.textContent ?? "")?.[0];
    if (!word) continue;
    const tags: string[] = [];
    for (let el = node.parentElement; el && el !== root; el = el.parentElement) {
      if (["STRONG", "B", "EM", "I", "U", "S", "SUP", "SUB"].includes(el.tagName)) tags.push(el.tagName.toLowerCase());
    }
    found[word] = tags.sort().join(" ");
  }
  return found;
});

const span = (word: string, style = "") =>
  `<span style="font-size:11pt;font-family:Arial,sans-serif;font-weight:400;font-style:normal;text-decoration:none;vertical-align:baseline;white-space:pre-wrap;${style}">${word} </span>`;
const WORDS = [
  span("gobicno"),
  span("gpodebljano", "font-weight:700"),
  span("gkurziv", "font-style:italic"),
  span("gpodcrtano", "text-decoration:underline"),
  span("gprecrtano", "text-decoration:line-through"),
  span("ggore", "vertical-align:super"),
  span("gdolje", "vertical-align:sub"),
  span("goboje", "font-weight:700;font-style:italic"),
];
/** The v1 sheet has bold and italic only; v4 has underline and raised and lowered letters too, v5 struck through. */
const EXPECTED = {
  1: { gobicno: "", gpodebljano: "strong", gkurziv: "em", gpodcrtano: "", gprecrtano: "", ggore: "", gdolje: "", goboje: "em strong" },
  4: { gobicno: "", gpodebljano: "strong", gkurziv: "em", gpodcrtano: "u", gprecrtano: "", ggore: "sup", gdolje: "sub", goboje: "em strong" },
  5: { gobicno: "", gpodebljano: "strong", gkurziv: "em", gpodcrtano: "u", gprecrtano: "s", ggore: "sup", gdolje: "sub", goboje: "em strong" },
};
const PLAIN = "gobicno gpodebljano gkurziv gpodcrtano gprecrtano ggore gdolje goboje";
const google = (inside: string) =>
  `<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-00000000-7fff-0000-0000-000000000000">${inside}</b>`;
const p = (inside: string) => `<p dir="ltr" style="line-height:1.38;margin-top:0pt;margin-bottom:0pt;">${inside}</p>`;

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

for (const version of [1, 4, 5] as const) {
  for (const [name, html] of [
    ["a span alone", google(WORDS.join(""))],
    ["one paragraph", google(p(WORDS.join("")))],
    ["two paragraphs", google(p(WORDS.slice(0, 4).join("")) + "<br>" + p(WORDS.slice(4).join("")))],
    ["a web page's spans", `<p>${WORDS.join("")}</p>`],
  ] as const) {
    // A page that is not a Google document brings its underline as before: not at all.
    const expected = name === "a web page's spans" ? { ...EXPECTED[version], gpodcrtano: "" } : EXPECTED[version];
    test(`v${version}, ${name}: the look is the one in the document`, async ({ page }) => {
      const sheet = await openSheet(page, version);
      await paste(page, html, PLAIN);
      await expect(sheet).toContainText("goboje");
      expect(await looks(page)).toEqual(expected);
      // One step of undo takes the whole paste back.
      await page.keyboard.press("Control+Z");
      await expect(sheet).not.toContainText("gobicno");
      await expect(sheet).not.toContainText("goboje");
    });
  }
}

/** Headings as a web page, a Word page and a Google document write them; only the part bold on its own takes the mark. */
const HEADINGS = `<h1 style="font-weight:700">gobicno naslov</h1>
<h2 class="MsoHeading2"><span style="font-weight:bold">gkurziv naslov</span></h2>
${google(`<h1 dir="ltr">${span("gdolje")}</h1><h2 dir="ltr">${span("ggore", "font-weight:700")}</h2>`)}
<h2>gprecrtano <span style="font-weight:700">gpodebljano</span></h2>`;

for (const version of [1, 4] as const) {
  test(`v${version}: a heading is not marked bold for being a bold heading`, async ({ page }) => {
    const sheet = await openSheet(page, version);
    await paste(page, HEADINGS, "gobicno naslov\ngkurziv naslov\ngdolje\nggore\ngprecrtano gpodebljano");
    await expect(sheet).toContainText("gpodebljano");
    expect(await looks(page)).toEqual({ gobicno: "", gkurziv: "", gdolje: "", ggore: "", gprecrtano: "", gpodebljano: "strong" });
  });
}

test("a Word page keeps the look of its letters", async ({ page }) => {
  const sheet = await openSheet(page, 4);
  await paste(page, `<html><body><!--StartFragment--><div class="WordSection1">
    <p class="MsoNormal">gobicno <b><span style="font-weight:normal">ggore </span></b><span style="vertical-align:super">gpodcrtano</span></p>
    <p class="MsoNormal">gkurziv</p></div><!--EndFragment--></body></html>`, "gobicno ggore gpodcrtano\ngkurziv");
  await expect(sheet).toContainText("gkurziv");
  expect(await looks(page)).toEqual({ gobicno: "", ggore: "", gpodcrtano: "sup", gkurziv: "" });
});

/** A Google document's paragraphs: aligned by style, with spaces that follow one another, and an underlined link. */
const LAID_OUT = google([
  `<p dir="ltr" style="line-height:1.38;text-align: center;margin-top:0pt;">${span("Naslov u sredini")}</p>`,
  `<p dir="ltr" style="line-height:1.38;text-align: right;margin-top:0pt;">${span("Potpis  desno")}</p>`,
  `<p dir="ltr" style="line-height:1.38;text-align: justify;margin-top:0pt;">${span("Obostrano   poravnato")}${span(" i dalje")}</p>`,
  p(`${span("  Uvod")}<a href="https://primjer.hr/">${span("poveznica", "text-decoration:underline")}</a>`),
].join(""));
const LAID_OUT_LINES = ["Naslov u sredini ", "Potpis  desno ", "Obostrano   poravnato  i dalje ", "  Uvod poveznica "];

for (const version of [1, 4, 5] as const) {
  test(`v${version}: the spaces of a Google document stay, and v5 keeps its alignment`, async ({ page }) => {
    const sheet = await openSheet(page, version);
    await paste(page, LAID_OUT, LAID_OUT_LINES.join("\n"));
    await expect(sheet).toContainText("poveznica");
    const paragraphs = () => sheet.locator(":scope > p").filter({ hasText: /Naslov|Potpis|Obostrano|Uvod/u })
      .evaluateAll((found) => found.map((el) => [el.textContent, getComputedStyle(el).textAlign, el.getAttribute("data-align")]));
    const read = await paragraphs();
    expect(read.map(([text]) => text)).toEqual(LAID_OUT_LINES);
    expect(read.map(([, , align]) => align)).toEqual(version === 5 ? ["center", "right", "justify", "left"] : [null, null, null, null]);
    await expect(sheet.locator("u")).toHaveCount(0);
    // Nothing of the holding character is left.
    expect(await sheet.textContent()).not.toContain("\uFDD0");
    await page.keyboard.press("Control+Z");
    await expect(sheet).not.toContainText("Uvod");
  });
}

test("the notice speaks only of what did not come over", async ({ page }) => {
  const sheet = await openSheet(page, 5);
  const note = page.locator("[data-paste-offers] [data-paste-format]");
  await paste(page, google(`<p dir="ltr" style="text-align: center;">${span("gpodcrtano", "text-decoration:underline")}</p>`), "gpodcrtano");
  await expect(sheet).toContainText("gpodcrtano");
  await page.waitForTimeout(300);
  await expect(note).toHaveCount(0);
  await page.keyboard.press("Enter");
  await paste(page, google(p(span("gobicno") + span("goboje", "color:#ff0000"))), "gobicno goboje");
  await expect(note).toHaveText("Dio oblikovanja nije prenesen.");
});

test("a Word page's underline and spaces read as before", async ({ page }) => {
  const sheet = await openSheet(page, 5);
  await paste(page, `<html><body><!--StartFragment--><div class="WordSection1">
    <p class="MsoNormal" style="white-space:pre-wrap">gobicno   <u>gpodcrtano</u> <span style="text-decoration:underline">gkurziv</span></p>
    </div><!--EndFragment--></body></html>`, "gobicno gpodcrtano gkurziv");
  await expect(sheet).toContainText("gkurziv");
  expect(await looks(page)).toEqual({ gobicno: "", gpodcrtano: "", gkurziv: "" });
  await expect(sheet).toContainText("gobicno gpodcrtano gkurziv", { useInnerText: false });
});

test("a work the service gives no underline gets none from a paste", async ({ page }) => {
  const sheet = await openSheet(page, 5, false);
  await paste(page, google(p(span("gpodcrtano", "text-decoration:underline"))), "gpodcrtano");
  await expect(sheet).toContainText("gpodcrtano");
  await expect(sheet.locator("u")).toHaveCount(0);
  await expect(page.locator("[data-paste-offers] [data-paste-format]")).toHaveText("Dio oblikovanja nije prenesen.");
});
