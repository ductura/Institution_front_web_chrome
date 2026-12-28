// ED-POB-04: a window that closes gives the text back with the caret where it was, so a command from the list runs on the
// place the person saw when they pressed Ctrl+K. All invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const id = (n: number) => `00000000-0000-4000-8000-0000000004${String(n).padStart(2, "0")}`;
const line = (n: number, text: string) => ({ type: "paragraph", id: id(n), children: [{ type: "text", text, marks: [] }] });
const jcs = canonicalizeJcs({ ...FIXTURE_V4, sources: [], nodes: [line(10, "Prvi redak"), line(11, "Drugi redak")] });

async function openWork(page: Page) {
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
    return route.fulfill({ json: {
      ...result, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
      documentHash: createHash("sha256").update(jcs).digest("hex"), document: Buffer.from(jcs).toString("base64"),
    } });
  });
  await page.goto(`/aplikacija${work.path}`);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  return editor;
}

test.use({ viewport: { width: 1440, height: 900 } });

test("the focus that comes back right after a click leaves the caret in the clicked line, not at the start of the work", async ({ page }) => {
  const editor = await openWork(page);
  // In the click itself, so no speed of the machine decides: the focus leaves the text and comes back, as when a window
  // opens and closes, and the browser then reports the caret it has put at the start of the text.
  await editor.evaluate((el) => {
    el.addEventListener("click", () => {
      const report = () => document.dispatchEvent(new Event("selectionchange"));
      report();
      const other = document.body.appendChild(document.createElement("input"));
      other.focus();
      other.remove();
      (el as HTMLElement).focus();
      report();
    }, { once: true });
  });
  await editor.locator("p", { hasText: "Drugi redak" }).click();
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Pretraži naredbe" });
  await search.fill("Pretvori u");
  await expect(page.getByRole("option", { name: "Pretvori u…" })).toBeVisible();
  await search.press("Enter");
  await page.getByRole("menu", { name: "Pretvori u" }).getByRole("menuitem", { name: "Poglavlje", exact: true }).click();
  await expect(editor.locator("h2")).toHaveText(["Drugi redak"]);
  await expect(editor.locator("p").first()).toHaveText("Prvi redak");
});
