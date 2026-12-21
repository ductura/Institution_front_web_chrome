// ED-OGL-26: "Izmjene od zadnje predaje" as in the ogledni rad: one changed paragraph at a time, the old and the new words in the
// same paragraph, and the way to that paragraph in the work. Invented work, invented server.
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { jcs, prototipDokument } from "../test-fakes/viz-prototip";
import { axe } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

type Node = { type: string; id: string; children: { type: string; text?: string }[] };

/** The last submission: two paragraphs had other words, and one has been removed since. */
function submitted() {
  const doc = structuredClone(prototipDokument());
  const nodes = doc.nodes as Node[];
  const swap = (from: string, to: string) => {
    const child = nodes.flatMap((node) => node.children).find((one) => one.text?.includes(from));
    if (!child) throw new Error(`Missing in the sample: ${from}`);
    child.text = child.text!.replace(from, to);
  };
  swap("jednostavna i jeftina praksa", "vrlo jednostavna navika");
  swap("slažu se da čitanje naglas pomaže", "pokazuju da čitanje naglas uvijek pomaže");
  nodes.push({ ...structuredClone(nodes.at(-1)!), id: "00000000-0000-4000-8000-0000000026ff",
    children: [{ ...nodes.at(-1)!.children[0]!, text: "Ovaj odlomak više nije dio rada." }] });
  return doc;
}

async function openDialog(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  const server = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const result = server.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    return result === "hang" ? undefined : route.fulfill(result);
  });
  await page.route("**/api/v1/works/*/versions", (route) => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 2, savedMinute: "2026-11-20T10:00:00.000Z", afterDeadline: false }], nextBeforeRevision: null,
  } }));
  await page.route("**/api/v1/works/*/versions/2", (route) => route.fulfill({ json: { revision: 2, document: jcs(submitted()) } }));
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await page.locator('[data-student-tools] [data-toolbar-action="more"]').click();
  await page.getByRole("menuitem", { name: /^Prikaz(?! i)/ }).click();
  await page.getByRole("menuitem", { name: "Izmjene od zadnje predaje", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Izmjene od zadnje predaje" });
  await expect(dialog.getByRole("status")).toHaveText("Predaja 1, izmjena 1 od 3");
  return dialog;
}

for (const width of [400, 1050, 1250, 1440]) {
  test(`the changes since the last submission, one at a time, at ${width}px`, async ({ page }, info) => {
    const dialog = await openDialog(page, width);
    const text = dialog.locator("[data-submitted-change]");
    await expect(dialog.getByRole("heading", { name: "Uvod" })).toBeVisible();
    await expect(text.locator("del").first()).toBeVisible();
    await expect(text.locator("ins").first()).toBeVisible();
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await axe(page, info, `izmjene-${width}`);

    await dialog.getByRole("button", { name: "Prethodna izmjena" }).click();
    await expect(dialog.getByRole("status")).toHaveText("Predaja 1, izmjena 3 od 3");
    await expect(text.locator("del")).toHaveText("Ovaj odlomak više nije dio rada.");
    await expect(dialog.getByRole("button", { name: "Pokaži u radu" })).toHaveCount(0);

    await dialog.getByRole("button", { name: "Prethodna izmjena" }).click();
    await expect(dialog.getByRole("heading", { name: "Zaključak" })).toBeVisible();
    await dialog.getByRole("button", { name: "Pokaži u radu" }).click();
    await expect(dialog).toHaveCount(0);
    const place = page.locator(".ProseMirror p[data-node-id]").filter({ hasText: "Zaključno, pregledani izvori" });
    await expect(place).toBeInViewport();
    expect(await place.evaluate((el) => el.contains(document.getSelection()?.anchorNode ?? null))).toBe(true);
  });
}

test("the paragraph has the paper of the dark sheet", async ({ page }, info) => {
  await page.addInitScript(() => { localStorage.setItem("ductura.theme", "dark"); localStorage.setItem("ductus.sheetTheme", "dark"); });
  const dialog = await openDialog(page, 1440);
  await expect(dialog.locator("[data-submitted-change]")).toHaveCSS("background-color", "rgb(45, 46, 44)");
  await axe(page, info, "izmjene-tamno");
});