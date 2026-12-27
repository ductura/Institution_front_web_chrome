// ED-POB-37: a passage copied in one work and pasted into another keeps a citation only of a source the other work lists;
// the rest is read as text, no source is added, and one undo takes the whole paste back. Real keys, invented texts and sources.
// Pictures for docs/snimke/ed-pob-37 are taken with SNIMKE=1.
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme, settle } from "./a11y/check";
import { clickBarTool } from "./fixtures/bar-tool";
import { openInEditor } from "./fixtures/long-work";
import { id } from "./fixtures/teacher-submitted";
import { expect, test } from "./fixtures/test";

const shots = process.env.SNIMKE === "1" ? "../../docs/snimke/ed-pob-37" : null;
if (shots) test.use({ deviceScaleFactor: 2 });

const run = (text: string) => ({ type: "text", text, marks: [] });
const source = (n: number, family: string, year: number) => ({ id: id(n), type: "book", authors: [{ kind: "person", family, given: "Ivo" }], year, title: `Ogledna knjiga ${n}`, place: "Zagreb", publisher: "Ogledna naklada" });
const [LISTED, SECOND, THIRD] = [source(600, "Oglednić", 2019), source(601, "Primjerić", 2020), source(602, "Uzorković", 2021)];
const cite = (sourceId: string, locator?: string) => ({ type: "citation", sourceId, ...(locator ? { locator } : {}) });
const work = (sources: object[], ...paragraphs: object[][]) => Buffer.from(canonicalizeJcs({ schemaVersion: 4, sources, nodes: paragraphs.map((children, n) => ({ type: "paragraph", id: id(n + 1), children })) }));

const FIRST = work([LISTED, SECOND, THIRD],
  [run("Vrt okuplja susjede "), cite(LISTED.id, "12"), run(" i traje.")],
  [run("Dogovor drži vrt živim "), cite(SECOND.id), cite(THIRD.id, "7"), run(" i nakon prve godine.")]);
const OTHER = work([LISTED], [run("Drugi rad ima svoj uvod.")]);

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`a citation pasted into another work at ${width}px, dark`, async ({ page, context }, info) => {
    test.setTimeout(60_000);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height });
    let sheet = await openInEditor(page, FIRST);
    await expect(sheet.locator("[data-citation]")).toHaveCount(3);
    await sheet.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+C");

    sheet = await openInEditor(page, OTHER);
    await setTheme(page, "dark");
    await expect(sheet).toContainText("Drugi rad ima svoj uvod.");
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Control+V");
    await expect(sheet).toContainText("Dogovor drži vrt živim (Primjerić, 2020; Uzorković, 2021, str. 7) i nakon prve godine.");
    const cited = sheet.locator("[data-citation]");
    await expect(cited).toHaveCount(1);
    await expect(cited).toHaveAttribute("data-source-id", LISTED.id);
    await expect(cited).toHaveAttribute("data-cite-label", "(Oglednić, 2019, str. 12)");
    await settle(page);
    await axe(page, info, `navod-u-drugi-rad-${width}`);
    if (shots) await page.screenshot({ path: `${shots}/poslije-${width}-tamna.png` });

    await page.keyboard.press("Escape");
    await sheet.press("Control+Z");
    await expect(sheet).not.toContainText("Vrt okuplja susjede");
    await expect(sheet).not.toContainText("Dogovor drži");
    await expect(cited).toHaveCount(0);
    await expect(sheet).toContainText("Drugi rad ima svoj uvod.");
  });
}

test("a formatted footnote pasted into another work follows the same rule, and a copy from the second view is the same", async ({ page, context }) => {
  test.setTimeout(60_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  const note = { type: "footnote", text: "Usporedi i , o vrtu.", content: [run("Usporedi "), cite(LISTED.id, "12"), { ...run("i "), marks: ["italic"] }, cite(SECOND.id), cite(THIRD.id, "7"), run(", o vrtu.")] };
  const first = work([LISTED, SECOND, THIRD], [run("Vrt okuplja susjede"), note, run(" i traje "), cite(SECOND.id), run(".")]);
  const copied = async () => {
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Control+C");
    return page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const read = async (type: string) => (await item!.getType(type)).text();
      return { html: await read("text/html"), text: await read("text/plain") };
    });
  };
  let sheet = await openInEditor(page, first);
  await expect(sheet.locator("[data-citation]")).toHaveAttribute("data-cite-label", "(Primjerić, 2020)");
  await sheet.click();
  const main = await copied();
  expect(main.html).toContain("(Primjerić, 2020)</span>");
  await page.evaluate(() => navigator.clipboard.writeText("prazno"));
  await clickBarTool(page, "view", /^Prikaz ›/u);
  await page.getByRole("menuitem", { name: /Drugi dio rada/u }).click();
  await page.locator("[data-split-view] .ProseMirror").click();
  expect(await copied()).toEqual(main);

  // What is pasted is the copy from the second view.
  sheet = await openInEditor(page, OTHER);
  await expect(sheet).toContainText("Drugi rad ima svoj uvod.");
  await sheet.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Control+V");
  await expect(sheet).toContainText("i traje (Primjerić, 2020).");
  const pasted = sheet.locator("[data-footnote]");
  await expect(pasted).toHaveCount(1);
  await expect(pasted).toHaveAttribute("data-text", "Usporedi i (Primjerić, 2020; Uzorković, 2021, str. 7), o vrtu.");
  expect(JSON.parse((await pasted.getAttribute("data-content"))!)).toEqual([
    run("Usporedi "), cite(LISTED.id, "12"), { ...run("i "), marks: ["italic"] }, run("(Primjerić, 2020; Uzorković, 2021, str. 7), o vrtu."),
  ]);
  await sheet.press("Control+Z");
  await expect(pasted).toHaveCount(0);
  await expect(sheet).toContainText("Drugi rad ima svoj uvod.");
});

test("the plain footnote field keeps the cited author, page and note on paste", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1440, height: 900 });
  const first = work([LISTED], [run("Vrt "), cite(LISTED.id, "12"), run(" raste"), { type: "footnote", text: "Ogledni vrt." }]);
  const sheet = await openInEditor(page, first);
  await expect(sheet.locator("[data-citation]")).toHaveAttribute("data-cite-label", "(Oglednić, 2019, str. 12)");
  await sheet.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+C");
  await page.keyboard.press("Control+End");
  await clickBarTool(page, "insert", /^Umetni\b/u);
  await page.getByRole("dialog", { name: "Umetni", exact: true }).getByRole("button", { name: /^Fusnota/u }).click();
  const dialog = page.getByRole("dialog", { name: "Fusnota" });
  const field = dialog.getByLabel("Tekst fusnote");
  await field.press("Control+V");
  const words = "Vrt (Oglednić, 2019, str. 12) raste[Ogledni vrt.]";
  await expect(field).toHaveValue(words);
  await dialog.getByRole("button", { name: "Umetni" }).click();
  await expect(sheet.locator("[data-footnote]").last()).toHaveAttribute("data-text", words);
  await sheet.press("Control+Z");
  await expect(sheet.locator("[data-footnote]")).toHaveCount(1);
});
