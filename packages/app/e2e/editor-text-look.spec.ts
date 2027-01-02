// ED-POB-113, ED-POB-114.b: computed styles and sizes, which jsdom does not have. Synthetic text only.
import { createHash } from "node:crypto";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { REVISION_ZERO_V5_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { SCREENS } from "./a11y/screens";
import { allTools, pressTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { axe, hiddenFocus, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const red = { type: "textColor", color: "red" };
const paragraph = (n: number, text: string, marks: unknown[]) => ({ type: "paragraph", id: id(n), children: [{ type: "text", text, marks }] });

async function openWork(page: Page) {
  const jcs = canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [
    paragraph(1, "Obična crta ispod crvenih slova.", ["underline", red]),
    paragraph(2, "Dvostruka crta kao tekst.", [{ type: "underlineStyle", style: "double" }, "strike", red]),
    paragraph(3, "Zelena valovita crta.", [{ type: "underlineStyle", style: "wavy", color: "green" }, red]),
  ] });
  const fake = generatedServer("puno");
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/evidence/commit") return;
    const response = fake.answer("student", request.method(), path, request.postData());
    if (response === "hang") return;
    if (path !== "/api/v1/evidence/open") return route.fulfill(response);
    const result = JSON.parse(response.body ?? "{}");
    delete result.schemaVersion;
    return route.fulfill({ headers: { "ductura-underline": "v4" }, json: {
      ...result, workKind: "text", workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

test("a line as the text has the color of the letters; a line with its own color keeps it", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const editor = await openWork(page);
  const drawn = await editor.locator("[data-text-color]").evaluateAll((all) => all.map((node) => {
    const style = getComputedStyle(node);
    return { line: style.textDecorationLine, kind: style.textDecorationStyle, same: style.textDecorationColor === style.color };
  }));
  expect(drawn).toEqual([
    { line: "underline", kind: "solid", same: true },
    { line: "underline", kind: "double", same: true },
    // Its own color is drawn by the element around the letters, which get no second line.
    { line: "none", kind: "solid", same: true },
  ]);
});

for (const width of [390, 1440]) {
  test.describe(`the two windows at ${width} px`, () => {
    test.use({ hasTouch: width < 900 });
    test("swatches are large enough for a finger where one is used", async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await openWork(page);
      for (const [command, name] of [["Boja slova", "boja"], ["Vrsta podcrtavanja", "crta"]] as const) {
        await page.getByRole("button", { name: "Svi alati i naredbe", exact: true }).first().click();
        await pressTool(page, allTools(page).list.getByRole("option", { name: new RegExp(`^${command}`, "u") }).first());
        const dialog = page.getByRole("dialog", { name: command, exact: true });
        await expect(dialog).toBeVisible();
        const boxes = await dialog.locator(".text-look-swatch").evaluateAll((all) => all.map((node) => (node as HTMLElement).offsetWidth * 1000 + (node as HTMLElement).offsetHeight));
        expect(boxes).toEqual(Array<number>(13).fill(width < 900 ? 44044 : 32032));
        if (process.env.SNIMKE) for (const scheme of ["light", "dark"] as const) {
          await setTheme(page, scheme);
          await page.screenshot({ path: `${process.env.SNIMKE}/${name}-${width}-${scheme}.png`, animations: "disabled" });
        }
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
      }
    });
  });
}
