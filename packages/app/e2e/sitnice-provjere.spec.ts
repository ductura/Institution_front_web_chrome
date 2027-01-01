// ED-41 (P2-12): Sitnice in "Provjere" of the group Pregled. A slip typed in the work is listed with its
// "Prije i poslije", "Popravi" fixes it, and "Vrati" takes the fix back while the text is unchanged. The server
// is the VIZ "puno" scenario; every person and text is invented.
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Locator } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { axe, settle } from "./a11y/check";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { signedCommits } from "./fixtures/signed-commits";
import { generatedServer } from "./viz/server";

async function student(page: Page) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const result = server.answer("student", req.method(), new URL(req.url()).pathname);
    return result === "hang" ? undefined : route.fulfill(result);
  });

  // Static VIZ receipts belong to a different segment. Save the typed text first,
  // then allow a named point only on the latest revision signed for this work.
  const result = server.answer("student", "POST", "/api/v1/evidence/open");
  if (result === "hang" || !result.body) throw new Error("Missing work in puno");
  const work = JSON.parse(result.body) as { documentId: string; currentRevision: number };
  let revision = work.currentRevision;
  const points: number[] = [];
  await signedCommits(page, work, (saved) => { revision = saved; });
  await page.route("**/api/v1/works/*/checkpoints", (route) => {
    const request = route.request();
    expect(request.method()).toBe("POST");
    expect(new URL(request.url()).pathname).toBe(`/api/v1/works/${work.documentId}/checkpoints`);
    expect(request.postDataJSON()).toEqual({ name: "Prije ispravka", expectedRevision: revision });
    expect(revision).toBeGreaterThan(points.at(-1) ?? work.currentRevision);
    points.push(revision);
    return route.fulfill({ json: { outcome: "saved", revision } });
  });
  return points;
}

async function skipGuide(page: Page) {
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
}

async function openChecks(page: Page) {
  const tab = page.getByRole("tab", { name: /Pregled/ });
  // On a phone the right column is a sheet behind this button.
  if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
  await tab.click();
  // The group opens on its first screen, where the row of views is folded under "Svi alati pregleda" (the prototype's).
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.getByRole("button", { name: "Provjere", exact: true }).click();
}

test("ED-41: Sitnice lists a slip with Prije i poslije, fixes it and Vrati takes the fix back", async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const points = await student(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);

  // A space before a comma: the editor keeps it as typed (a double space would be folded by the browser).
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.insertText("Probni odlomak , za provjeru.");
  await expect(sheet).toContainText("Probni odlomak , za");

  await openChecks(page);
  const fixes = page.getByRole("region", { name: "Sitnice" });
  const item = fixes.getByRole("list", { name: "Sitnice u tekstu" }).getByRole("listitem").filter({ hasText: "Probni" });
  await expect(item).toContainText("Razmak ispred interpunkcije");

  await item.getByText("Prije i poslije").click();
  await expect(item.getByText("Prije:")).toBeVisible();
  await expect(item.locator("del")).toContainText("␣");
  await expect(item.locator("ins")).toHaveCount(0);

  await item.getByRole("button", { name: "Popravi" }).click();
  await expect(fixes.getByRole("status").filter({ hasText: "Popravljeno." })).toBeVisible();
  await expect(sheet).toContainText("Probni odlomak, za");
  await expect(item).toHaveCount(0);
  expect(points).toHaveLength(1);

  await fixes.getByRole("button", { name: "Vrati" }).click();
  await expect(fixes.getByRole("status").filter({ hasText: "Vraćeno kako je bilo." })).toBeVisible();
  await expect(sheet).toContainText("Probni odlomak , za");
  await expect(fixes.getByRole("button", { name: "Vrati" })).toHaveCount(0);
});

for (const [width, height] of [[390, 844], [1280, 900]] as const) {
  test(`NOVO-1: Sitnice offers the space after a sentence and %, and leads to what the student decides at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    const points = await student(page);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    await skipGuide(page);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText("Probni kraj.Novi udio je 5 % ( probno).");
    await expect(sheet).toContainText("Probni kraj.Novi");
    await openChecks(page);

    const fixes = page.getByRole("region", { name: "Sitnice" });
    const items = fixes.getByRole("list", { name: "Sitnice u tekstu" }).getByRole("listitem");
    const percent = items.filter({ hasText: "Znak % može prijeći u novi red" }).filter({ hasText: "udio je 5 %" });
    await percent.getByText("Prije i poslije").click();
    await expect(percent.locator("ins")).toContainText("čvrsti razmak");
    const note = fixes.getByRole("list", { name: "Provjerite sami" }).getByRole("listitem").filter({ hasText: "Razmak uz zagradu" });
    await note.scrollIntoViewIfNeeded();
    await settle(page);
    await axe(page, info, `sitnice-${width}`);

    await percent.getByRole("button", { name: "Popravi" }).click();
    await items.filter({ hasText: "Nedostaje razmak nakon rečenice" }).filter({ hasText: "Probni kraj" }).getByRole("button", { name: "Popravi" }).click();
    await expect.poll(() => sheet.evaluate((el) => el.textContent)).toContain("Probni kraj. Novi udio je 5\u00a0% ( probno).");
    expect(points).toHaveLength(2);
    await note.getByRole("button", { name: "Pokaži u tekstu" }).click();
    await expect(page.getByRole("dialog", { name: "Svi alati pregleda" })).toHaveCount(0);
    await expect(sheet).toBeFocused();
  });
}

test("ED-NOV-04: checking and visiting a possible personal detail never copies it into the panel or edits it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const points = await student(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  const email = "mlin@example.invalid";
  await page.keyboard.insertText("Kontakt mlin@");
  await page.keyboard.press("Control+b");
  await page.keyboard.insertText("example");
  await page.keyboard.press("Control+b");
  await page.keyboard.insertText(".invalid");
  const bold = sheet.locator("p").filter({ hasText: email }).locator("strong, b");
  await expect(bold).toHaveText("example");
  await expect(sheet).toContainText(email);
  const before = await sheet.textContent();
  await openChecks(page);
  const panel = page.getByRole("region", { name: "Osobni podaci", exact: true });
  await panel.getByRole("button", { name: "Provjeri osobne podatke" }).click();
  const jump = panel.getByRole("button", { name: /Idi na mjesto .*adresa e-pošte/u }).last();
  await expect(jump).toBeVisible();
  await expect(panel).not.toContainText(email);
  await jump.click();
  await expect(page.getByRole("dialog", { name: "Svi alati pregleda" })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => {
    const selection = document.getSelection();
    if (!selection?.rangeCount || !selection.isCollapsed) return "";
    const range = selection.getRangeAt(0).cloneRange();
    const paragraph = range.startContainer.parentElement?.closest("p");
    if (!paragraph) return "";
    range.setEndAfter(paragraph);
    return range.toString();
  })).toBe(email);
  expect(await sheet.textContent()).toBe(before);
  await expect(bold).toHaveText("example");
  expect(points).toHaveLength(0);
});

// SNIMKE=1 writes the pictures of docs/snimke; a plain run only checks.
async function shot(page: Page, name: string, at: Locator) {
  if (!process.env.SNIMKE) return;
  const dir = path.resolve(process.cwd(), "../../docs/snimke/ED-POB-179");
  mkdirSync(dir, { recursive: true });
  await at.scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
}

for (const width of [1440, 400]) test(`ED-POB-179: findings are listed by effort; Popravi sve shows each place and one Vrati returns all (${width})`, async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width, height: 900 });
  const points = await student(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(sheet).toBeVisible({ timeout: 20_000 });
  await sheet.click();
  for (const line of ["Istraživanja pokazuju da svi mladi čitaju manje.", "Probni odlomak ,s dva sitna previda ,za popravak.", "Ovdje treba dopuna [?] kasnije.", "Ja mislim da je ovo jako bitno za nas.", "Ustanova HZJZ objavila je nalaz."]) {
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.insertText(line);
  }

  await openChecks(page);
  const findings = page.locator("li[data-finding-id]");
  await expect(findings.first()).toHaveAttribute("data-severity", "required");
  const efforts = await findings.evaluateAll((list) => list.filter((li) => li.getAttribute("data-severity") === "advisory").map((li) => Number(li.getAttribute("data-effort"))));
  expect(efforts).toEqual([...efforts].sort());
  expect(new Set(efforts).size).toBeGreaterThan(1);
  await expect(findings.filter({ hasText: "Brzo" }).first()).toBeVisible();

  const fixes = page.getByRole("region", { name: "Sitnice" });
  const items = fixes.getByRole("list", { name: "Sitnice u tekstu" }).getByRole("listitem");
  await expect(items.first()).toBeVisible();
  const count = await items.count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i++) await expect(items.nth(i).getByText("Prije i poslije")).toBeVisible();

  await shot(page, `popis-${width}`, findings.first());
  await shot(page, `sitnice-${width}`, items.first());

  const before = await sheet.innerText();
  await fixes.getByRole("button", { name: `Popravi sve (${count})` }).click();
  await expect(fixes.getByRole("status").filter({ hasText: `Popravljeno: ${count}.` })).toBeVisible();
  await expect(sheet).toContainText("Probni odlomak, s dva sitna previda, za popravak.");
  expect(points).toHaveLength(1);
  await fixes.getByRole("button", { name: "Vrati" }).click();
  await expect.poll(() => sheet.innerText()).toBe(before);
});
