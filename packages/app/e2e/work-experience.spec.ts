// The approved sample and every text-work state share the manuscript experience.
// All institutions, people, text and receipts here are invented contract fixtures.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { TestInfo } from "@playwright/test";

import { settle, type Theme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";

type Vector = { route: string; name: string; response?: { status: number; body: unknown } };
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as Vector[];
function vector(route: string, name: string): Record<string, unknown> {
  const found = vectors.find((item) => item.route === route && item.name === name)?.response;
  if (!found || found.status !== 200 || typeof found.body !== "object" || found.body === null) throw new Error(`Missing successful contract vector ${route}/${name}`);
  return structuredClone(found.body) as Record<string, unknown>;
}

const RECEIPT = vector("student.submission.get", "potvrdeno");
const PAYLOAD = (RECEIPT.receipt as { payload: { assignmentId: string; documentId: string; revision: number } }).payload;
const ID = PAYLOAD.assignmentId;
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d42";
const TITLE = "Izmišljeni seminar o gradskim vrtovima";
const CHAPTER = "Izmišljeno poglavlje o susjedstvu";
const PARAGRAPH = "Stanari su u izmišljenom vrtu dijelili sjeme, razgovarali o biljkama i zapisivali svoja opažanja.";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const VERSION_PATH = `/api/v1/works/${encodeURIComponent(PAYLOAD.documentId)}/versions/${PAYLOAD.revision}`;
const VIEWS = [
  { width: 1440, height: 900 },
  { width: 1050, height: 900 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 400, height: 844 },
  { width: 390, height: 844 },
  { width: 360, height: 780 },
] as const;
// Canonical key order, a known text schema and fresh invented block identifiers.
const DOCUMENT = JSON.stringify({ nodes: [
  { children: [{ marks: [], text: CHAPTER, type: "text" }], id: "5f0c1e8a-3b7d-4c2e-9a61-0d4e8b2f7c13", level: 2, type: "heading" },
  { children: [{ marks: [], text: PARAGRAPH, type: "text" }], id: "8b3e2d71-6c4f-4a90-b5d2-e17f0a9c3b46", type: "paragraph" },
], schemaVersion: 1 });
const OPENED = { ...vector("evidence.open.post", "opened"), document: Buffer.from(DOCUMENT).toString("base64"),
  documentHash: createHash("sha256").update(DOCUMENT).digest("hex") };

type WorkState = "not_started" | "in_progress" | "submitted";
async function institution(page: Page, initial: WorkState) {
  let workState = initial;
  const calls = { writes: [] as string[], versions: [] as string[] };
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    // These existing list endpoints use POST for reads; every actual mutation still counts.
    const listRead = request.method() === "POST" && ["/api/v1/comments/list", "/api/v1/suggestions/list"].includes(path);
    if (path.startsWith("/api/v1/") && !["GET", "HEAD", "OPTIONS"].includes(request.method()) && !listRead) calls.writes.push(`${request.method()} ${path}`);
    if (request.method() === "GET" && /^\/api\/v1\/works\/[^/]+\/versions\/[^/]+$/.test(path)) calls.versions.push(path);
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: {
    role: "student", institution: { displayName: "Izmišljeni fakultet" }, journalScope: "d".repeat(64), sessionTag: "izmisljena-oznaka-prijave-0201",
  } }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [{ id: COURSE, name: "Izmišljeni kolegij", assignments: [
    { id: ID, title: TITLE, dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
  ] }] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [{ assignmentId: ID, workState }] } }));
  await page.route(`**/api/v1/assignments/${ID}/start`, (route) => {
    workState = "in_progress";
    return route.fulfill({ json: vector("student-work.start.post", "started") });
  });
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: OPENED }));
  await page.route("**/api/v1/comments/list", (route) => route.fulfill({ json: { comments: [] } }));
  await page.route(`**/api/v1/student/assignments/${ID}/submission`, (route) => route.fulfill({ json: RECEIPT }));
  await page.route(`**${VERSION_PATH}`, (route) => route.fulfill({ json: {
    ...vector("work.version.get", "submitted-snapshot"), revision: PAYLOAD.revision, document: DOCUMENT, sameAsSubmitted: true,
  } }));
  return calls;
}

async function keepTheme(page: Page, theme: Theme) {
  // The actual page must read and retain the person's saved choice through Start.
  await page.addInitScript((value) => {
    localStorage.setItem("ductura.theme", value);
    localStorage.setItem("ductus.sheetTheme", value);
  }, theme);
}

async function sample(page: Page, theme: Theme) {
  await page.setViewportSize(VIEWS[0]);
  await page.goto("/aplikacija/ogledni-rad");
  await expect(page.locator("#writing h2")).toHaveCount(7, { timeout: 20_000 });
  await page.locator('#left [data-act="settings"]').click();
  await page.locator("#themeUI").selectOption(theme);
  await page.locator("#paperUI").selectOption(theme);
  await page.locator('#modal [data-act="storeSettings"]').click();
  await expect(page.locator("#modal")).not.toBeVisible();
  await expect(page.locator("#paper")).toHaveAttribute("data-sheet-theme", theme);
}

async function changePaperAndRestore(page: Page, theme: Theme) {
  await page.locator('[data-student-tools] [data-toolbar-action="more"]').click();
  await page.getByRole("menuitem", { name: "Prikaz i čitanje", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Prikaz i čitanje", exact: true });
  const paper = settings.getByRole("combobox", { name: "Papir", exact: true });
  const other = theme === "dark" ? "light" : "dark";
  await paper.selectOption(other);
  await expect(page.locator("main > .sheet")).toHaveAttribute("data-sheet-theme", other);
  await paper.selectOption(theme);
  await expect(page.locator("main > .sheet")).toHaveAttribute("data-sheet-theme", theme);
  await settings.getByRole("button", { name: "Gotovo", exact: true }).click();
}

type Measures = {
  paper: Record<string, number>;
  title: Record<string, number>;
  colors: { paper: string; ink: string; title: string };
  body: Record<string, number> | null;
  heading: Record<string, number> | null;
  headingAlign: string | null;
};
async function measure(page: Page): Promise<Measures> {
  await page.evaluate(async () => { await document.fonts.ready; });
  await settle(page);
  await page.locator("[data-work-scroll]").evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
  return page.evaluate(() => {
    const paper = document.querySelector<HTMLElement>('[data-work-experience] [data-work-scroll] > [data-sheet-theme]')!;
    const title = paper.querySelector<HTMLElement>("[data-work-title]")!;
    const body = paper.querySelector<HTMLElement>('#writing, .editor-surface .ProseMirror, [data-submitted-editor] .ProseMirror');
    const heading = body?.querySelector<HTMLElement>("h1,h2,h3,h4");
    const head = document.querySelector<HTMLElement>('#head, [data-work-experience] > [data-editor-chrome]')!;
    const tools = document.querySelector<HTMLElement>('#tools, [data-above-sheet]')!;
    const p = getComputedStyle(paper), t = getComputedStyle(title), box = paper.getBoundingClientRect();
    const type = (el: HTMLElement) => {
      const s = getComputedStyle(el);
      return { size: parseFloat(s.fontSize), line: parseFloat(s.lineHeight), weight: Number(s.fontWeight), tracking: parseFloat(s.letterSpacing) };
    };
    return {
      paper: { top: box.top, left: box.left, width: box.width, paddingLeft: parseFloat(p.paddingLeft), paddingRight: parseFloat(p.paddingRight),
        radius: parseFloat(p.borderTopLeftRadius), headerHeight: head.getBoundingClientRect().height, toolsHeight: tools.getBoundingClientRect().height },
      // Text differs between the example and the assignment. Its wrapping and title height are intentionally unconstrained.
      title: { ...type(title), marginTop: parseFloat(t.marginTop), marginBottom: parseFloat(t.marginBottom) },
      colors: { paper: p.backgroundColor, ink: p.color, title: t.color },
      body: body ? type(body) : null,
      heading: heading ? type(heading) : null,
      headingAlign: heading ? getComputedStyle(heading).textAlign : null,
    };
  });
}

function sameManuscript(actual: Measures, reference: Measures, label: string) {
  for (const part of ["paper", "title"] as const) for (const [key, expected] of Object.entries(reference[part])) {
    expect(Math.abs(actual[part][key]! - expected), `${label}: ${part}.${key}`).toBeLessThan(1);
  }
  expect(actual.colors, `${label}: paper and manuscript colors`).toEqual(reference.colors);
  if (actual.body !== null) {
    expect(reference.body).not.toBeNull();
    for (const [key, expected] of Object.entries(reference.body!)) expect(Math.abs(actual.body[key]! - expected), `${label}: body.${key}`).toBeLessThan(.2);
  }
  if (actual.heading !== null) {
    expect(reference.heading).not.toBeNull();
    for (const [key, expected] of Object.entries(reference.heading!)) expect(Math.abs(actual.heading[key]! - expected), `${label}: heading.${key}`).toBeLessThan(.2);
    expect(actual.headingAlign, `${label}: chapter heading alignment`).toBe(reference.headingAlign);
  }
}

async function view(page: Page, info: TestInfo, state: string, theme: Theme, size: typeof VIEWS[number]) {
  await page.setViewportSize(size);
  const isSample = state === "sample";
  const paper = page.locator(isSample ? "#paper" : "main > .sheet");
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await expect(paper).toHaveAttribute("data-sheet-theme", theme);
  await expect(paper.locator("[data-work-title]")).toHaveCount(1);
  if (isSample) {
    await expect(paper).toHaveCSS("overflow", "hidden");
    await expect(paper.locator("[data-work-ornament]")).toHaveCSS("border-start-end-radius", "0px");
  }
  if (size.width > 920) {
    await expect(page.locator(isSample ? "#right" : 'aside[aria-label="Bočni panel"]')).toBeVisible();
    if (!isSample) await expect(page.locator('aside[aria-label="Bočni panel"] #right-tab-comments')).toHaveAttribute("aria-selected", "true");
  } else {
    await expect(page.locator(isSample ? "#right" : 'aside[aria-label="Bočni panel"]')).toBeHidden();
    // The side panel collapses before the bottom dock takes over.
    const dock = page.locator(isSample ? "#dock" : '[data-student-dock=""]');
    if (size.width <= 760) await expect(dock).toBeInViewport({ ratio: .99 });
    else await expect(dock).toBeHidden();
  }
  if (size.width === 1050) await expect(page.locator(isSample ? "#left" : 'aside[aria-label="Struktura rada"]')).toBeHidden();
  if (isSample && size.width > 760 && size.width <= 1090) {
    await expect(page.locator("#head .logoArea")).toHaveCSS("width", "203px");
  }
  const metrics = await measure(page);
  const toolCenters = await page.locator(isSample ? "#tools" : "[data-above-sheet]").evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>("button, select")].flatMap((el) => {
      const box = el.getBoundingClientRect();
      return box.width && box.height && el.checkVisibility() && !el.closest("dialog, [role=menu]") ? [box.top + box.height / 2] : [];
    }));
  expect(Math.max(...toolCenters) - Math.min(...toolCenters), `${state} toolbar stays in one row`).toBeLessThan(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${state} does not overflow at ${size.width}`).toBe(true);
  await page.screenshot({ path: info.outputPath(`${state}-${size.width}-${theme}.png`), fullPage: true, animations: "disabled", caret: "hide" });
  return metrics;
}

for (const theme of ["dark", "light"] as const) {
  test(`sample manuscript is the new and started work standard (${theme})`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await keepTheme(page, theme);
    const calls = await institution(page, "not_started");
    await sample(page, theme);
    const reference = new Map<number, Measures>();
    for (const size of VIEWS) reference.set(size.width, await view(page, info, "sample", theme, size));

    await page.goto(PATH);
    const start = page.getByRole("button", { name: `Započni rad: ${TITLE}`, exact: true });
    await expect(start).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    for (const size of VIEWS) sameManuscript(await view(page, info, "new", theme, size), reference.get(size.width)!, `new/${theme}/${size.width}`);
    await changePaperAndRestore(page, theme);
    expect(calls.writes, "opening a new work must not start a document or its evidence journal").toEqual([]);

    await start.click();
    const editor = page.locator('.editor-surface .ProseMirror[contenteditable="true"]').first();
    await expect(editor).toContainText(PARAGRAPH, { timeout: 20_000 });
    await skipGuide(page);
    expect(calls.writes.filter((call) => call === `POST /api/v1/assignments/${ID}/start`)).toHaveLength(1);
    expect(calls.writes).toContain("POST /api/v1/evidence/open");
    await expect(start).toHaveCount(0);
    for (const size of VIEWS) sameManuscript(await view(page, info, "started", theme, size), reference.get(size.width)!, `started/${theme}/${size.width}`);
    expect(await page.evaluate(() => [localStorage.getItem("ductura.theme"), localStorage.getItem("ductus.sheetTheme")])).toEqual([theme, theme]);
    await info.attach("sample-measurements", { body: JSON.stringify(Object.fromEntries(reference), null, 2), contentType: "application/json" });
  });

  test(`submitted work keeps the sample manuscript and the exact receipt snapshot (${theme})`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await keepTheme(page, theme);
    const calls = await institution(page, "submitted");
    await sample(page, theme);
    const reference = new Map<number, Measures>();
    for (const size of VIEWS) reference.set(size.width, await view(page, info, "sample", theme, size));

    await page.goto(PATH);
    const editor = page.locator("[data-submitted-editor] .ProseMirror");
    await expect(editor).toContainText(PARAGRAPH, { timeout: 20_000 });
    await expect(editor).toHaveAttribute("contenteditable", "false");
    await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    await expect(page.locator("[data-submitted-bar]")).toHaveCount(0);
    const receipt = page.getByRole("link", { name: "Otvori potvrdu o predaji", exact: true });
    await expect(receipt).toHaveAttribute("href", `${PATH}/predaja/potvrda`);
    for (const size of VIEWS) {
      sameManuscript(await view(page, info, "submitted", theme, size), reference.get(size.width)!, `submitted/${theme}/${size.width}`);
      await expect(receipt, `receipt/${theme}/${size.width}`).toBeInViewport({ ratio: .99 });
      if (size.width === 1440) await expect(page.locator('aside[aria-label="Struktura rada"]').getByText(CHAPTER, { exact: false }).first()).toBeVisible();
      if (size.width === 1440) await expect(page.locator("footer")).toContainText("18 riječi");
    }
    await page.locator('[data-student-dock=""] [data-dock="contents"]').click();
    const contents = page.getByRole("dialog", { name: "Struktura rada" });
    await expect(contents.getByText(CHAPTER, { exact: false }).first()).toBeVisible();
    await expect(contents.locator("[data-submitted-word-count]")).toHaveText("Riječi: 18");
    await expect(contents.locator('[data-dock="write"]')).toHaveText("Čitaj");
    await page.keyboard.press("Escape");
    await changePaperAndRestore(page, theme);
    expect(calls.versions.length).toBeGreaterThan(0);
    expect([...new Set(calls.versions)]).toEqual([VERSION_PATH]);
    expect(calls.writes, "the receipt snapshot must not open a writing journal or send a mutation").toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("ductus.sheetTheme"))).toBe(theme);
  });
}

// Reload the same assignment through the in_progress route without making
// edits. Selection changes exercise the ninth control without mutating text.
test.describe("Mobile dock after Start and on return", () => {
  test.use({ hasTouch: true, isMobile: true });
  for (const width of [320, 360, 390]) {
    test(`${width}: the same tools occupy the same targets after reopening`, async ({ page }) => {
      test.setTimeout(60_000);
      await page.setViewportSize({ width, height: 780 });
      const calls = await institution(page, "not_started");
      const start = page.getByRole("button", { name: `Započni rad: ${TITLE}`, exact: true });
      const editor = page.locator('.editor-surface .ProseMirror[contenteditable="true"]').first();
      const dock = page.locator('[data-student-dock=""]');
      const inspect = async () => {
        await expect(editor).toContainText(PARAGRAPH, { timeout: 20_000 });
        await skipGuide(page);
        await expect(start).toHaveCount(0);
        await editor.focus();
        await page.keyboard.press("Control+End");
        const controls = dock.locator("button, select");
        const read = async (count: number) => {
          await expect(controls).toHaveCount(count);
          await expect(dock).toBeInViewport({ ratio: 0.99 });
          await settle(page);
          const items = await controls.evaluateAll(nodes => nodes.map(node => {
            const { x, y, width, height } = node.getBoundingClientRect();
            const name = node.getAttribute("aria-label") ?? node.textContent?.trim();
            const disabled = node.matches(":disabled");
            const hit = node.contains(document.elementFromPoint(x + width / 2, y + height / 2));
            return { name, kind: node.tagName, disabled, hit, x, y, width, height };
          }));
          let right = 0;
          for (const item of items) {
            expect(item.x, item.name).toBeGreaterThanOrEqual(right - 0.1);
            expect(item.width, item.name).toBeGreaterThanOrEqual(34);
            expect(item.height, item.name).toBeGreaterThanOrEqual(44);
            if (!item.disabled) expect(item.hit, item.name).toBe(true);
            right = item.x + item.width;
          }
          expect(right).toBeLessThanOrEqual(width + 0.1);
          return items;
        };
        const typing = await read(8);
        const actions = ["Poništi", "Podebljano", "Stil odlomka", "Umetni navod", "Umetni", "Pitanje mentoru"];
        const tail = ["Svi alati", "Spusti tipkovnicu"];
        expect(typing.map(item => item.name)).toEqual([...actions, ...tail]);
        await page.keyboard.press("Shift+ArrowLeft");
        const selected = await read(9);
        expect(selected.map(item => item.name)).toEqual([...actions, "Mentor", ...tail]);
        await dock.getByRole("button", { name: "Spusti tipkovnicu" }).tap();
        await expect(editor).not.toBeFocused();
        const navigation = await read(5);
        expect(navigation.map(item => item.name)).toEqual(["Sadržaj", "Izvori", "Piši", "Mentor", "Provjera"]);
        await expect(editor).toContainText(PARAGRAPH);
        return { typing, selected, navigation };
      };

      await page.goto(PATH);
      await expect(start).toBeVisible({ timeout: 20_000 });
      await expect(editor).toHaveCount(0);
      await start.tap();
      const fresh = await inspect();
      await page.reload();
      expect(await inspect()).toEqual(fresh);
      expect(calls.writes.filter(call => call === `POST /api/v1/assignments/${ID}/start`)).toHaveLength(1);
    });
  }
});
