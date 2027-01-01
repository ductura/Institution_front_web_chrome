// ED-OGL-26: "Izmjene od zadnje predaje" as in the ogledni rad: one changed paragraph at a time, as it was and as it is now, in the
// font of the work, and the way to that paragraph in the work. Invented work, invented server.
import { createHash } from "node:crypto";

import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { jcs, prototipDokument, prototipSnapshot } from "../test-fakes/viz-prototip";
import { axe } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

type Node = { type: string; id: string; children: { type: string; text?: string }[] };

/** The rest of an introduction as long as a real one. */
const LONG = " Tema je važna jer se rječnik u ranoj dobi povezuje s kasnijim razumijevanjem pročitanog teksta, a razlike među djecom vidljive su već pri "
  + "polasku u školu. U nastavi se čitanje naglas najčešće provodi na početku školskog dana, u trajanju od deset do petnaest minuta, i pritom učitelj "
  + "bira tekst prema dobi učenika. Rad najprije određuje osnovne pojmove, zatim uspoređuje nalaze domaćih i stranih istraživanja, a na kraju "
  + "raspravlja o tome što ti nalazi znače za svakodnevni rad u razredu. Ograničenje je rada to što se oslanja na objavljene izvore i ne donosi vlastito mjerenje.";
type Sample = ReturnType<typeof prototipDokument>;
const withLong = (doc: Sample): Sample => {
  const first = (doc.nodes as Node[]).find((node) => node.type === "paragraph")!.children[0]!;
  first.text += LONG;
  return doc;
};

/** The last submission: two paragraphs had other words, and one has been removed since. */
function submitted(long: boolean) {
  const doc = long ? withLong(prototipDokument()) : prototipDokument();
  const nodes = doc.nodes as Node[];
  const swap = (from: string, to: string) => {
    const child = nodes.flatMap((node) => node.children).find((one) => one.text?.includes(from));
    if (!child) throw new Error(`Missing in the sample: ${from}`);
    child.text = child.text!.replace(from, to);
  };
  swap("jednostavna i jeftina praksa", "vrlo jednostavna navika");
  swap("slažu se da čitanje naglas pomaže", "pokazuju da čitanje naglas uvijek pomaže");
  if (long) {
    swap("najčešće provodi na početku školskog dana", "provodi ujutro");
    swap("domaćih i stranih istraživanja", "stranih autora");
  }
  nodes.push({ ...structuredClone(nodes.at(-1)!), id: "00000000-0000-4000-8000-0000000026ff",
    children: [{ ...nodes.at(-1)!.children[0]!, text: "Ovaj odlomak više nije dio rada." }] });
  return doc;
}

async function openWork(page: Page, width: number, long = false) {
  await page.setViewportSize({ width, height: 900 });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  const server = generatedServer("prototip");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const result = server.answer("student", request.method(), new URL(request.url()).pathname, request.postData());
    if (result === "hang") return undefined;
    if (!long) return route.fulfill(result);
    // The work itself with the long introduction: the opened snapshot and its hash.
    const [short, whole] = [prototipSnapshot(), jcs(withLong(prototipDokument()))];
    return route.fulfill({ ...result, body: String(result.body).replaceAll(short.document, Buffer.from(whole, "utf8").toString("base64"))
      .replaceAll(short.documentHash, createHash("sha256").update(whole, "utf8").digest("hex")) });
  });
  await page.route("**/api/v1/works/*/versions", (route) => route.fulfill({ json: {
    versions: [{ kind: "submission", revision: 2, savedMinute: "2026-11-20T10:00:00.000Z", afterDeadline: false }], nextBeforeRevision: null,
  } }));
  await page.route("**/api/v1/works/*/versions/2", (route) => route.fulfill({ json: { revision: 2, document: jcs(submitted(long)) } }));
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

async function openDialog(page: Page, width: number, long = false) {
  await openWork(page, width, long);
  return showChanges(page);
}

async function showChanges(page: Page) {
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: "Izmjene od zadnje predaje", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Izmjene od zadnje predaje" });
  await expect(dialog.getByRole("status")).toHaveText("Predaja 1, izmjena 1 od 3");
  return dialog;
}

test("a submitted change reveals a hidden chapter only when the jump leaves the visible one", async ({ page }) => {
  await openWork(page, 1600);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const original = await editor.textContent();
  const conclusion = editor.locator("p[data-node-id]").filter({ hasText: "Zaključno, pregledani izvori" });
  await page.getByRole("button", { name: /^Radnje za poglavlje: .*Uvod/u }).click();
  await page.getByRole("menuitem", { name: "Prikaži samo ovo poglavlje" }).click();
  await expect(conclusion).toHaveAttribute("aria-hidden", "true");

  const first = await showChanges(page);
  await first.getByRole("button", { name: "Pokaži u radu" }).click();
  await expect(editor.locator("[data-submitted-change-jump]")).toContainText("jednostavna i jeftina praksa");
  await expect(conclusion).toHaveAttribute("aria-hidden", "true");

  const second = await showChanges(page);
  await second.getByRole("button", { name: "Sljedeća izmjena" }).click();
  await expect(second.getByRole("heading", { name: "Zaključak" })).toBeVisible();
  await second.getByRole("button", { name: "Pokaži u radu" }).click();
  await expect(conclusion).toBeInViewport();
  await expect(conclusion).toHaveAttribute("data-submitted-change-jump", "");
  expect(await conclusion.evaluate((el) => el.contains(document.getSelection()?.anchorNode ?? null))).toBe(true);
  expect(await editor.textContent()).toBe(original);
});

for (const width of [400, 1050, 1250, 1440]) {
  test(`the changes since the last submission, one at a time, at ${width}px`, async ({ page }, info) => {
    if (width === 400) await page.emulateMedia({ reducedMotion: "reduce" });
    const dialog = await openDialog(page, width);
    const text = dialog.locator("[data-submitted-change]");
    await expect(dialog.getByRole("heading", { name: "Uvod" })).toBeVisible();
    await expect(text.locator("del").first()).toBeVisible();
    const font = (el: Element) => getComputedStyle(el).fontFamily;
    expect(await text.first().evaluate(font)).toBe(await page.locator(".ProseMirror p[data-node-id]").first().evaluate(font));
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
    await expect(place).toHaveAttribute("data-submitted-change-jump", "");
    expect(await place.evaluate((el) => el.contains(document.getSelection()?.anchorNode ?? null))).toBe(true);
    expect(await place.evaluate((el) => {
      const style = getComputedStyle(el);
      return style.animationName !== "none" || style.outlineStyle !== "none";
    })).toBe(true);
    if (width === 400) await expect(place).not.toHaveAttribute("data-submitted-change-jump", "");
    await page.keyboard.type("X");
    await expect(place).toContainText("XZaključno");
    await expect(page.locator(".ProseMirror [data-submitted-change-jump]")).toHaveCount(0);
  });
}

for (const width of [400, 1440]) {
  test(`a long introduction as it was and as it is now, at ${width}px`, async ({ page }, info) => {
    const dialog = await openDialog(page, width, true);
    const was = dialog.getByRole("region", { name: "Prije" });
    const is = dialog.getByRole("region", { name: "Sada" });
    await expect(was.locator("del")).toHaveText(["vrlo", "navika", "ujutro", "autora"]);
    await expect(is.locator("ins")).toHaveText(["i jeftina praksa", "najčešće", "na početku školskog dana", "domaćih i", "istraživanja"]);
    const numbers = (marks: Element[]) => marks.map((el) => el.getAttribute("data-change"));
    expect(await was.locator("del").evaluateAll(numbers)).toEqual(["1", "2", "4", "6"]);
    expect(await is.locator("ins").evaluateAll(numbers)).toEqual(["2", "3", "4", "5", "6"]);
    await was.locator("del", { hasText: "navika" }).hover();
    await expect(is.locator("ins[data-active]")).toHaveText("i jeftina praksa");
    const [left, right] = [await was.boundingBox(), await is.boundingBox()];
    if (width === 400) expect(right!.y).toBeGreaterThan(left!.y + left!.height);
    else expect(right!.y).toBeCloseTo(left!.y, 0);
    expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await axe(page, info, `izmjene-dugo-${width}`);
  });
}

test("the paragraph has the paper of the dark sheet", async ({ page }, info) => {
  await page.addInitScript(() => { localStorage.setItem("ductura.theme", "dark"); localStorage.setItem("ductus.sheetTheme", "dark"); });
  const dialog = await openDialog(page, 1440);
  for (const sheet of await dialog.locator("[data-submitted-change]").all()) await expect(sheet).toHaveCSS("background-color", "rgb(34, 35, 35)");
  await axe(page, info, "izmjene-tamno");
});
// ED-POB-72: the same changes marked in the text of the work itself, on and off from the View menu.
test("changes since the last submission are shown in the text and hidden again", async ({ page }) => {
  await openWork(page, 1600);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  const toggle = async (name: string) => {
    await clickBarTool(page, "view", /^Prikaz ›/u);
    await page.getByRole("menuitem", { name, exact: true }).click();
  };
  await toggle("Prikaži izmjene u tekstu");
  await expect(editor.locator("ins").first()).toBeVisible();
  await expect(editor.locator("del[data-submitted-removed], [data-submitted-removed] del").first()).toBeVisible();
  await page.locator("[data-submitted-removed]").first().evaluate((el) => el.scrollIntoView({ block: "center" }));
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/pob72-izmjene-u-tekstu.png` });
  await toggle("Sakrij izmjene u tekstu");
  await expect(editor.locator("ins, [data-submitted-removed]")).toHaveCount(0);
});
