// ED-POB-134: "Traži i zamijeni" finds by wildcards and by place, and "Idi na" goes to a numbered place of the work, all from
// the keyboard. All invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const uid = (n: number) => `abababab-abab-4bab-8bab-${String(n).padStart(12, "0")}`;
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const note = (value: string) => ({ type: "footnote", text: value });
const LONG = "Ogledna rečenica o vrtu i kompostu stoji ovdje samo zato da rad ima više stranica. ".repeat(14);
const jcs = canonicalizeJcs({
  ...structuredClone(FIXTURE_V4),
  sources: [],
  nodes: [
    { type: "heading", id: uid(1), level: 1, children: [text("Istraživanje vrta")] },
    { type: "paragraph", id: uid(2), children: [text("Prvi istraživač piše o vrtu"), note("O istraživanju u vrtu."), text(".")] },
    ...Array.from({ length: 9 }, (_, i) => ({ type: "paragraph", id: uid(10 + i), children: [text(LONG)] })),
    { type: "heading", id: uid(3), level: 1, children: [text("Rasprava")] },
    { type: "paragraph", id: uid(4), children: [text("Drugi istraživač piše o tlu"), note("O tlu."), text(".")] },
    { type: "table", id: uid(5), header: true, stripes: false, landscape: false, rows: [["Vrt", "Udio"], ["Istraživani vrt", "12 %"]], title: "Udio po vrtu", source: "izrada autora" },
    { type: "paragraph", id: uid(6), children: [text("Završna ogledna rečenica.")] },
  ],
} as unknown as Parameters<typeof canonicalizeJcs>[0]);
const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

for (const [width, height] of [[390, 844], [1440, 900]] as const) test.describe(`${width}px`, () => {
  test.use({ viewport: { width, height }, ...(width === 390 ? { isMobile: true, hasTouch: true } : {}) });
  test(`the find window takes wildcards and goes to a numbered place at ${width}px`, async ({ page }, info) => {
    test.setTimeout(45_000);
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      const response = fake.answer("student", request.method(), pathname, request.postData());
      if (response === "hang") return;
      if (pathname !== "/api/v1/evidence/open") return route.fulfill(response);
      const result = JSON.parse(response.body ?? "{}");
      delete result.schemaVersion;
      return route.fulfill({ json: {
        ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
      } });
    });
    const look = async (name: string) => {
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        await axe(page, info, `idi-na-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);

    const openWindow = async () => {
      await page.keyboard.press("Control+k");
      await page.getByRole("dialog", { name: "Svi alati" }).getByRole("combobox").fill("Popis pojava");
      await page.keyboard.press("Enter");
      // The phone's sheet of tools says first what the tool does.
      if (width === 390) await page.getByRole("button", { name: "Otvori popis" }).press("Enter");
      const opened = page.getByRole("dialog", { name: "Traži i zamijeni" });
      await expect(opened).toBeVisible();
      return opened;
    };
    await sheet.getByText("Prvi istraživač").click();
    const dialog = await openWindow();
    await dialog.getByLabel("Pronađi", { exact: true }).fill("istraživ*");
    await expect(dialog).toContainText("Nema podudaranja.");
    await axe(page, info, `idi-na-prazno-${width}`);
    await dialog.getByRole("checkbox", { name: /^Zamjenski znakovi/u }).press("Space");
    await expect(dialog.getByRole("heading", { name: "Pronađeno 5" })).toBeVisible();
    await look("znakovi");
    for (const [scope, found] of [["samo u naslovima", 1], ["samo u tablicama", 1], ["samo u fusnotama", 1]] as const) {
      await dialog.getByLabel("Opseg traženja").selectOption({ label: scope });
      await expect(dialog.getByRole("heading", { name: `Pronađeno ${found}` })).toBeVisible();
    }
    const goTo = dialog.getByRole("region", { name: "Idi na" });
    await expect(goTo.getByLabel("Mjesto").locator("option")).toHaveText(["stranica", "poglavlje", "tablica", "fusnota"]);
    await goTo.getByLabel("Mjesto").selectOption({ label: "fusnota" });
    await goTo.getByLabel("Broj").fill("7");
    await page.keyboard.press("Enter");
    await expect(goTo.getByRole("status")).toHaveText("Tog broja nema. Brojevi idu od 1 do 2.");
    await goTo.scrollIntoViewIfNeeded();
    await look("idi-na");
    await goTo.getByLabel("Broj").fill("2");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(sheet.getByText("Drugi istraživač")).toBeInViewport();
    await look("skok");
    if (width === 390) return;
    const again = await openWindow();
    await again.getByRole("region", { name: "Idi na" }).getByLabel("Broj").fill("1");
    await page.keyboard.press("Enter");
    await expect(sheet.getByText("Prvi istraživač")).toBeInViewport();
  });
});
