// IDE-R2, IDE-A10, IDE-R4: the citation window offers the sources of the chapter first and shows the student's notes on
// the chosen one; citations one after another are joined and put in order from the citation's window. All invented.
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
const uid = (n: number) => `abababab-abab-4bab-8bab-00000000000${n}`;
const source = (n: number, family: string, given: string, year: number, title: string) =>
  ({ id: uid(n), type: "article", authors: [{ kind: "person", family, given }], year, title, journal: "Ogledni časopis" });
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const cite = (n: number) => ({ type: "citation", sourceId: uid(n) });
const jcs = canonicalizeJcs({
  ...structuredClone(FIXTURE_V4),
  sources: [source(1, "Primjerić", "Ana", 2019, "Ogledni članak o kompostu"), source(2, "Čempresić", "Borna", 2021, "Ogledni članak o vrtu"),
    source(3, "Uzorković", "Cvita", 2012, "Ogledni članak o tlu"), source(4, "Oglednić", "Dora", 2016, "Ogledni članak o vodi")],
  nodes: [
    { type: "heading", id: uid(5), level: 1, children: [text("Uvod")] },
    { type: "paragraph", id: uid(6), children: [text("Voda je ogledna tema "), cite(4), text(".")] },
    { type: "heading", id: uid(7), level: 1, children: [text("Tlo i vrt")] },
    { type: "paragraph", id: uid(8), children: [text("O vrtu se piše često "), cite(3), text(" "), cite(1), text(" "), cite(2), text(".")] },
    { type: "paragraph", id: uid(9), children: [text("Ovdje dolazi nova tvrdnja o vrtu.")] },
  ],
} as unknown as Parameters<typeof canonicalizeJcs>[0]);
const NOTES = [
  { id: uid(1), quote: null, page: "14", note: "Uzet zbog podataka o vlazi, za raspravu u drugom poglavlju." },
  { id: uid(2), quote: "Ogledni navod iz članka.", page: "15", note: null },
];
const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

for (const [width, height] of [[390, 844], [1440, 900]] as const) test.describe(`${width}px`, () => {
  // The phone's dock ("Umetni navod") is there only for a touch screen.
  test.use({ viewport: { width, height }, ...(width === 390 ? { isMobile: true, hasTouch: true } : {}) });
  test(`a citation starts from the chapter and its notes, and neighbours are put in order at ${width}px`, async ({ page }, info) => {
    test.setTimeout(60_000);
    const fake = generatedServer("puno");
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (request.method() === "GET" && /\/sources\/[^/]+\/notes$/u.test(pathname)) return route.fulfill({ json: { notes: pathname.includes(uid(2)) ? NOTES : [] } });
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
        await axe(page, info, `navod-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    await page.goto(`/aplikacija${work.path}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);

    await sheet.getByText("Ovdje dolazi nova tvrdnja").click();
    await page.keyboard.press("End");
    await page.getByRole("button", { name: /^(?:Navod|Umetni navod)$/u }).filter({ visible: true }).first().click();
    const dialog = page.getByRole("dialog", { name: "Umetni navod" });
    const chapter = dialog.getByRole("region", { name: "Već navedeni u ovom poglavlju" });
    await expect(chapter.getByRole("button")).toHaveCount(3);
    await expect(chapter.getByRole("button").first()).toContainText("Ogledni članak o vrtu");
    await expect(chapter).not.toContainText("Ogledni članak o vodi");
    await look("poglavlje");
    await chapter.getByRole("button").first().press("Enter");
    const notes = dialog.getByRole("region", { name: "Vaše bilješke uz izvor" });
    await expect(notes).toContainText("Str. 14: Uzet zbog podataka o vlazi");
    await expect(notes).toContainText("Str. 15: „Ogledni navod iz članka.”");
    await look("biljeske");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    const cites = sheet.locator("p", { hasText: "O vrtu se piše" }).locator("[data-cite-label]");
    const labels = () => cites.evaluateAll((all) => all.map((node) => node.getAttribute("data-cite-label")).join(""));
    await cites.first().click();
    const run = page.getByRole("group", { name: "Navodi zaredom (3)" });
    await expect(run.getByRole("button")).toHaveText(["Spoji u jednu zagradu", "Složi abecedno"]);
    await look("zaredom");
    await run.getByRole("button", { name: "Spoji u jednu zagradu" }).press("Enter");
    await expect.poll(labels).toBe("(Uzorković, 2012; Primjerić, 2019; Čempresić, 2021)");
    await cites.first().click();
    await expect(run.getByRole("button")).toHaveText(["Složi abecedno"]);
    await run.getByRole("button", { name: "Složi abecedno" }).press("Enter");
    await expect.poll(labels).toBe("(Čempresić, 2021; Primjerić, 2019; Uzorković, 2012)");
    await look("slozeno");
    await page.keyboard.press("Control+z");
    await expect.poll(labels).toBe("(Uzorković, 2012; Primjerić, 2019; Čempresić, 2021)");
  });
});
