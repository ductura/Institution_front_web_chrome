// OPORAVAK-SLANJA: the text of this device replaced with the server's version, read in "Povijest rada". Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const MINE = "Zaključak donosi usporedbu triju oglednih gradova i pokazuje gdje se odvojeno prikupljanje isplati.";
const id = (n: number) => `10000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const text = (value: string) => [{ type: "text", text: value, marks: [] }];
const STARTING = [
  { type: "heading", id: id(1), level: 1, children: text("Kompostiranje u gradskim četvrtima") },
  { type: "paragraph", id: id(2), children: text("Gradovi sve češće uvode odvojeno prikupljanje biootpada, ali se njegov uspjeh razlikuje od četvrti do četvrti. Rad uspoređuje tri ogledna grada i traži što te razlike objašnjava.") },
  { type: "heading", id: id(3), level: 2, children: text("Podaci i postupak") },
  { type: "paragraph", id: id(4), children: text("Za svaku su četvrt prikupljeni podaci o broju kućanstava, udaljenosti spremnika i količini predanog biootpada tijekom jedne godine.") },
];

async function serve(page: Page) {
  const state: { refusing: boolean; events: { source: string; steps: string }[] } = { refusing: true, events: [] };
  const fake = generatedServer("puno");
  const doc = structuredClone(FIXTURE_V4) as { nodes: unknown[] };
  doc.nodes = STARTING;
  const bytes = Buffer.from(canonicalizeJcs(doc));
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/v1/evidence/commit")) {
      if (state.refusing) return route.fulfill({ status: 422, json: { status: "invalid" } });
      for (const segment of (request.postDataJSON() as { segments: string[] }).segments) {
        const { events } = JSON.parse(Buffer.from(segment, "base64").toString("utf8")) as { events: { source: string; steps: unknown }[] };
        state.events.push(...events.map(({ source, steps }) => ({ source, steps: JSON.stringify(steps) })));
      }
      return undefined; // The receipt is not part of this test.
    }
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return undefined;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ json: { ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      document: bytes.toString("base64"), documentHash: createHash("sha256").update(bytes).digest("hex") } });
  });
  return state;
}

const editorOf = (page: Page) => page.locator('.ProseMirror[contenteditable="true"]').first();

test.use({ deviceScaleFactor: process.env.SNIMKE ? 2 : 1 });

for (const width of [1440, 390]) {
  test(`the replaced text is read in "Povijest rada" (${width})`, async ({ page, context }) => {
    test.slow();
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height: 900 });
    const shot = async (name: string, theme = "tamna") => {
      if (process.env.SNIMKE) await page.screenshot({ path: `${process.env.SNIMKE}/${name}-${width}-${theme}.png`, animations: "disabled" });
    };
    const server = await serve(page);
    await page.goto(`/aplikacija${work.path}`);
    await expect(editorOf(page)).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await setTheme(page, "dark");
    await editorOf(page).focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type(MINE);
    await page.getByRole("button", { name: "Odluči o razlici" }).click({ timeout: 20_000 });
    const take = page.getByRole("button", { name: "Uzmi verziju s poslužitelja" });
    await expect(take).toBeEnabled({ timeout: 20_000 });
    await take.scrollIntoViewIfNeeded();
    await shot("1-izbor");
    server.refusing = false;
    await take.click();
    await expect(take).toHaveCount(0, { timeout: 20_000 });
    await expect(editorOf(page)).not.toContainText(MINE, { timeout: 20_000 });

    await page.goto(`/aplikacija${work.path}?povijest=1`);
    const dialog = page.getByRole("dialog", { name: "Povijest rada" });
    const row = dialog.getByRole("button", { name: /^Kopija teksta s ovog uređaja/u });
    await expect(row).toHaveCount(1, { timeout: 20_000 });
    await expect(dialog.locator("#work-history-list")).toBeVisible({ timeout: 20_000 });
    await setTheme(page, "dark");
    await axe(page, test.info(), `kopija-popis-${width}`);
    await shot("2-povijest-rada");
    await row.click();
    const opened = page.getByRole("dialog", { name: /^Kopija teksta s ovog uređaja/u });
    await expect(opened).toContainText(MINE);
    await shot("3-otvorena-kopija");
    await opened.getByRole("button", { name: "Stavi u međuspremnik" }).click();
    await expect(opened.getByRole("status")).toHaveText("Tekst je u međuspremniku.");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(MINE);
    await axe(page, test.info(), `kopija-otvorena-${width}`);
    await shot("4-u-meduspremniku");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    // One type for the whole copy, the study and place lines above the text too.
    const types = await opened.locator('[role="document"] p').evaluateAll((all) => [...new Set(all.map((one) => `${getComputedStyle(one).fontFamily} ${getComputedStyle(one).fontSize}`))]);
    expect(types).toHaveLength(1);
    await setTheme(page, "light");
    await axe(page, test.info(), `kopija-otvorena-svijetla-${width}`);
    await shot("4-u-meduspremniku", "svijetla");

    // The text goes back only by the author's own paste, and the record says so.
    expect(server.events).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(opened).toHaveCount(0);
    await editorOf(page).focus();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Control+V");
    await expect(editorOf(page)).toContainText(MINE);
    await expect.poll(() => server.events.filter(({ steps }) => steps.includes(MINE)).map(({ source }) => source), { timeout: 30_000 }).toEqual(["paste"]);
  });
}
