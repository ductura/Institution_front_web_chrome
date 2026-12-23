import { createHash } from "node:crypto";
import { FIXTURE_V4, nid } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { generatedServer } from "./viz/server";
import { skipGuide } from "./fixtures/guide";
import { expect, installDefaultRoutes, test, type Page } from "./fixtures/test";
import { openDraft, studentPath } from "./fixtures/editor-draft";
import { settle } from "./a11y/check";

// Include both sides of each existing breakpoint and the phone/tablet/desktop QA sizes.
const widths = [1920, 1440, 1280, 1024, 921, 920, 768, 761, 760, 641, 640, 430, 414, 393, 390, 381, 380, 375, 360, 320];

async function open(page: Page, role: "student" | "teacher" | "sample") {
  await page.setViewportSize({ width: 320, height: 844 });
  if (role === "sample") {
    await page.goto("/aplikacija/ogledni-rad");
    await expect(page.locator("#writing h2").first()).toBeVisible();
    return;
  }
  // The sample is the plain sheet, without the title page a work opens with (FAK-21).
  await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "2"));
  await openDraft(page, role);
  if (role === "student") await expect(page.locator("article[data-pages=paper] .ProseMirror")).toBeVisible();
  // Both roles read T1. Wait out the temporary title while the course loads.
  await expect(page.locator("[data-work-title]")).toHaveText("Lokalni mediji i izborna kampanja");
  await expect(page.locator("[data-work-scroll] .ProseMirror p").first()).toBeVisible();
}

// WebKit can dispatch the scale change after the first stable frames of a resize.
// Wait for the requested scale and the manuscript itself, not just for the controls.
async function settledEditor(page: Page, zoom: number) {
  await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.body).zoom))).toBe(zoom);
  await page.evaluate(async () => { await document.fonts.ready; });
  await settle(page);
  await expect(page.locator("[data-work-scroll] > [data-sheet-theme]")).toBeVisible();
}

// The sample is a different work. Compare its geometry, type, colors and panels
// against both roles, and compare actual line breaks only for identical text.
async function measure(page: Page, sample: boolean) {
  return page.locator("[data-work-scroll] > [data-sheet-theme]").evaluate((el, sample) => {
    const { left, top, width } = el.getBoundingClientRect();
    const header = document.querySelector(sample ? "#head" : "[data-work-experience] > [data-editor-chrome]")!;
    const toolbar = document.querySelector(sample ? "#tools" : "[data-above-sheet]")!;
    const dock = document.querySelector(sample ? "#dock" : '[data-student-dock=""]');
    const head = header.getBoundingClientRect(), tools = toolbar.getBoundingClientRect();
    const foot = dock?.getBoundingClientRect();
    const paper = getComputedStyle(el);
    const title = el.querySelector("[data-work-title]")!;
    const titleBox = title.getBoundingClientRect();
    const type = getComputedStyle(title);
    const paragraph = el.querySelector(sample ? "#writing p" : ".ProseMirror p")!;
    const body = getComputedStyle(paragraph);
    const paragraphBox = paragraph.getBoundingClientRect();
    const visible = (element: Element | null) => {
      if (!element?.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
      const rect = element.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };
    const right = sample ? "#right" : 'aside[aria-label="Bočni panel"]';
    const lineBreaks = (text: Node) => {
      const lines: string[][] = [];
      const range = document.createRange();
      let lastY: number | undefined;
      for (const word of text.textContent!.matchAll(/\S+/gu)) {
        range.setStart(text, word.index);
        range.setEnd(text, word.index + word[0].length);
        const y = range.getBoundingClientRect().top;
        if (y !== lastY) lines.push([]);
        lines[lines.length - 1]!.push(word[0]);
        lastY = y;
      }
      return lines;
    };
    // Measure the same words with each paragraph's actual column and typography.
    // Keep the probe outside the editor so its text cannot enter a document or its history.
    const probe = paragraph.cloneNode(false) as HTMLElement;
    for (const name of probe.getAttributeNames()) probe.removeAttribute(name);
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;margin:0";
    for (const name of [
      "width", "box-sizing", "padding-inline", "border-inline-width", "font-family", "font-size", "font-weight",
      "font-style", "font-feature-settings", "font-kerning", "font-variant-ligatures", "line-height", "letter-spacing",
      "word-spacing", "overflow-wrap", "word-break", "white-space", "text-wrap", "text-align", "text-indent", "hyphens",
    ]) probe.style.setProperty(name, body.getPropertyValue(name));
    probe.textContent = "Stanari su u vrtu posadili prve biljke u travnju. Svako su jutro bilježili koliko je novih listova izraslo i kako se mijenjala boja cvijeta.";
    document.body.appendChild(probe);
    let paragraphLines: string[][];
    try {
      paragraphLines = lineBreaks(probe.firstChild!);
    } finally {
      probe.remove();
    }
    return {
      zoom: Number(getComputedStyle(document.body).zoom),
      wordsByLine: lineBreaks(title.firstChild!),
      paragraphLines,
      visibleContent: [header, toolbar, title, paragraph].every(visible),
      editable: paragraph instanceof HTMLElement && paragraph.isContentEditable,
      comments: visible(document.querySelector(right + ' #right-tab-comments[aria-selected="true"]')),
      dockLabels: Array.from(dock?.querySelectorAll("button") ?? [])
        .filter(visible).map(button => button.textContent!.trim()),
      panels: {
        left: visible(document.querySelector(sample ? "#left" : 'aside[aria-label="Struktura rada"]')),
        right: visible(document.querySelector(right)),
      },
      geometry: {
        left, top, width, titleLeft: titleBox.left, titleTop: titleBox.top, headerTop: head.top, headerHeight: head.height, headerWidth: head.width,
        titleWidth: titleBox.width, titleBefore: parseFloat(type.marginTop), titleAfter: parseFloat(type.marginBottom),
        paragraphLeft: paragraphBox.left, paragraphWidth: paragraphBox.width,
        paddingLeft: parseFloat(paper.paddingLeft), paddingRight: parseFloat(paper.paddingRight),
        toolsTop: tools.top, toolsHeight: tools.height,
        dockHeight: foot?.height ?? 0, dockWidth: foot?.width ?? 0,
        dockBottom: foot?.height ? window.innerHeight - foot.bottom : 0,
      },
      style: {
        boxSizing: paper.boxSizing, maxWidth: paper.maxWidth, background: paper.backgroundColor,
        titleFont: type.fontFamily, titleSize: type.fontSize, titleWeight: type.fontWeight, titleColor: type.color,
        ink: paper.color, titleLine: type.lineHeight, titleTracking: type.letterSpacing,
        whiteSpace: body.whiteSpace, textWrap: body.textWrap,
        bodyColor: body.color, bodyFont: body.fontFamily, bodySize: body.fontSize,
        bodyLine: body.lineHeight, bodyWeight: body.fontWeight, bodyTracking: body.letterSpacing,
        headerFont: getComputedStyle(header).fontFamily,
        toolFont: getComputedStyle(toolbar).fontFamily,
      },
    };
  }, sample);
}

test("paper, header, toolbar and dock follow the sample across draft breakpoints", async ({ context }, info) => {
  test.setTimeout(120_000);
  const reference = new Map<string, Awaited<ReturnType<typeof measure>>>();
  const studentLines = new Map<string, string[][]>();
  let wideSample: Awaited<ReturnType<typeof measure>> | undefined;
  let wideStudent: Awaited<ReturnType<typeof measure>> | undefined;
  for (const role of ["sample", "student", "teacher"] as const) {
    // Release the previous editor, its route handlers and its clock before switching roles.
    const page = await context.newPage();
    await installDefaultRoutes(page);
    await open(page, role);
    // A cold phone load can choose a different panel/column from resizing an open desktop.
    for (const [index, width] of [320, ...widths].entries()) {
      const view = index === 0 ? "320 initial" : String(width);
      // ED-TECNA-LJESTVICA caps zoom at 1 for a 760px-high window. Check all
      // physical coordinates against the reference at native scale, even at 1920.
      if (index !== 0) await page.setViewportSize({ width, height: width === 1920 ? 760 : 844 });
      await settledEditor(page, 1);
      const metrics = await measure(page, role === "sample");
      expect.soft(metrics.zoom, `${role} ${view} native zoom`).toBe(1);
      expect.soft(metrics.style.whiteSpace, `${role} ${view} manuscript spaces`).toBe("pre-wrap");
      expect.soft(metrics.visibleContent, `${role} ${view} visible manuscript and controls`).toBe(true);
      expect.soft(metrics.paragraphLines.length, `${role} ${view} multiline paragraph`).toBeGreaterThan(1);
      if (index === 0) {
        expect.soft(metrics.geometry.dockWidth, `${role} initial phone dock`).toBe(320);
        expect.soft(metrics.geometry.dockBottom, `${role} initial phone bottom`).toBe(0);
        expect.soft(metrics.geometry.width, `${role} initial phone paper`).toBe(320);
      }
      if (role === "sample") reference.set(view, metrics);
      else {
        const expected = reference.get(view)!;
        for (const key of Object.keys(expected.geometry) as (keyof typeof expected.geometry)[]) {
          expect.soft(Math.abs(metrics.geometry[key] - expected.geometry[key]), `${role} ${view} ${key}`).toBeLessThanOrEqual(1);
        }
        expect.soft(metrics.paragraphLines, `${role} ${view} paragraph line breaks`).toEqual(expected.paragraphLines);
        expect.soft(metrics.style, `${role} ${view} shared styles`).toEqual(expected.style);
        expect.soft(metrics.panels, `${role} ${view} side panels`).toEqual(expected.panels);
        expect.soft(metrics.comments, `${role} ${view} comments tab`).toBe(width > 920);
        expect.soft(metrics.editable, `${role} ${view} text permissions`).toBe(role === "student");
        if (role === "student") studentLines.set(view, metrics.wordsByLine);
        else expect.soft(metrics.wordsByLine, `teacher ${view} title line breaks`).toEqual(studentLines.get(view));
      }
      // The teacher comments instead of writing in the student's document.
      const actions = role === "teacher" ? ["Komentar", "Komentari"] : ["Piši", "Mentor"];
      expect.soft(metrics.dockLabels, `${role} ${view} dock actions`).toEqual(
        width <= 760 ? ["Sadržaj", "Izvori", ...actions, "Provjera"] : [],
      );
      expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${role} ${view} overflow`).toBeLessThanOrEqual(width);
      if (width === 1920) {
        // At 1920×844 the app enlarges both editors by 11%. The standalone
        // exercise stays at 100%. Compare CSS dimensions to the exercise and
        // the complete rendered geometry between roles, including the gutters.
        await page.setViewportSize({ width, height: 844 });
        await settledEditor(page, role === "sample" ? 1 : 1.11);
        const wide = await measure(page, role === "sample");
        expect.soft(wide.zoom, `${role} wide zoom`).toBe(role === "sample" ? 1 : 1.11);
        expect.soft(wide.visibleContent, `${role} wide manuscript and controls`).toBe(true);
        expect.soft(wide.paragraphLines.length, `${role} wide multiline paragraph`).toBeGreaterThan(1);
        if (role === "sample") wideSample = wide;
        else {
          for (const key of ["width", "titleWidth", "paragraphWidth", "headerHeight", "toolsHeight", "top"] as const) {
            expect.soft(Math.abs(wide.geometry[key] / wide.zoom - wideSample!.geometry[key]), `${role} logical ${key}`).toBeLessThanOrEqual(1);
          }
          expect.soft(wide.paragraphLines, `${role} wide paragraph line breaks`).toEqual(wideSample!.paragraphLines);
          expect.soft(wide.style, `${role} wide styles`).toEqual(wideSample!.style);
          expect.soft(wide.panels, `${role} wide panels`).toEqual(wideSample!.panels);
          if (role === "student") wideStudent = wide;
          else {
            expect.soft(wide.geometry, "wide role geometry").toEqual(wideStudent!.geometry);
            expect.soft(wide.wordsByLine, "wide title line breaks").toEqual(wideStudent!.wordsByLine);
          }
        }
        expect.soft(await page.evaluate(() => document.documentElement.scrollWidth), `${role} wide overflow`).toBeLessThanOrEqual(width);
      }
      if (index !== 0 && [1440, 390, 320].includes(width)) {
        await page.screenshot({ path: info.outputPath(`${role}-${width}.png`), animations: "disabled" });
      }
    }
    await page.close();
  }
});


// The wide-paper rule must not reach semantic children of the manuscript.
test("continuous draft hyphenation is limited to top-level text on screen", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ductura:editor:paged", "2"));
  await page.setViewportSize({ width: 1440, height: 900 });
  const doc = structuredClone(FIXTURE_V4);
  const words = "intercommunication characteristics institutionalization counterrevolutionary internationalization";
  for (const node of doc.nodes) {
    if (node.type === "heading") node.level = 2;
    if (node.type === "box") node.children[0]!.children = [{ type: "text", text: words, marks: [{ type: "lang", lang: "en" }] }];
    if (node.type === "image") {
      delete node.attachmentId;
      delete node.attachmentSha256;
      delete node.crop;
    }
  }
  doc.nodes.splice(3, 0,
    { type: "bulletItem", id: nid("aaaaaaaa-aaaa-4aaa-8aaa-000000000022"), children: [{ type: "text", text: words, marks: [] }] },
    { type: "orderedItem", id: nid("aaaaaaaa-aaaa-4aaa-8aaa-000000000023"), children: [{ type: "text", text: words, marks: [] }] },
  );
  const serialized = canonicalizeJcs(doc);
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const response = fake.answer("student", req.method(), path, req.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(serialized).digest("hex"),
      document: Buffer.from(serialized).toString("base64"),
    } });
  });
  await page.goto(studentPath);
  const editor = page.locator("[data-work-scroll] .ProseMirror[contenteditable=true]").first();
  await expect(editor).toBeVisible();
  await skipGuide(page);

  const paragraph = editor.locator(":scope > p:not([data-block])").first();
  const box = editor.locator('[data-box="theorem"] p');
  await expect(paragraph).toHaveCSS("hyphens", "manual");
  await expect(box).toHaveCSS("hyphens", "auto");
  await expect(box).toHaveText(words);
  for (const block of [
    editor.locator('[data-block="bullet-item"]'),
    editor.locator('[data-block="ordered-item"]'),
    editor.locator('[data-atom="table"] td').first(),
    editor.locator('[data-atom="table"] p'),
  ]) await expect(block).toHaveCSS("hyphens", "auto");

  // Test the cascade boundaries on this rendered work without changing its state.
  await editor.evaluate((el) => el.closest("[data-sheet-theme]")!.setAttribute("data-paged", ""));
  await expect(paragraph).toHaveCSS("hyphens", "auto");
  await editor.evaluate((el) => el.closest("[data-sheet-theme]")!.removeAttribute("data-paged"));
  for (const flag of ["data-submitted-text", "data-submitted-editor"]) {
    await editor.evaluate((el, name) => el.parentElement!.setAttribute(name, ""), flag);
    await expect(paragraph).toHaveCSS("hyphens", "auto");
    await editor.evaluate((el, name) => el.parentElement!.removeAttribute(name), flag);
  }
  await expect(paragraph).toHaveCSS("hyphens", "manual");
  await page.emulateMedia({ media: "print" });
  await expect(paragraph).toHaveCSS("hyphens", "auto");
});
