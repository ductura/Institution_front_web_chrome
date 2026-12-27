// IDE-R11: Pregled, Provjere: a table without a source and with empty cells is listed as advice, "Nije greška" takes
// one finding away and leaves the other, and an entry leads to the table. Every value is invented.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { SCREENS } from "./a11y/screens";
import { axe, settle } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const work = SCREENS.find(({ name }) => name === "student: rad")!;

async function openWork(page: Page) {
  const manuscript = structuredClone(FIXTURE_V4);
  for (const node of manuscript.nodes) {
    if (node.type === "heading") node.level = 2;
    if (node.type === "image") { delete node.attachmentId; delete node.attachmentSha256; delete node.crop; }
    if (node.type === "table") {
      delete node.source; delete node.merges; delete node.cellFills;
      Object.assign(node, { title: "Broj putnika po gradu", header: true, rows: [["", "2023.", "2024."], ["Zagreb", "120", ""], ["Split", "", "80"]] });
    }
  }
  const jcs = canonicalizeJcs({ ...manuscript, schemaVersion: 4 });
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
  // The teacher chooses the checks of a task; "str" is the structure of the work, which the tables belong to.
  await page.route("**/api/v1/student/assignments/*/text-check-config", (route) =>
    route.fulfill({ json: { enabledCheckIds: ["str"], lektaProfileId: null, citationStyle: "fpzg" } }));
  await page.goto(`/aplikacija${work.path}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const [width, height] of [[1440, 900], [390, 844]] as const) {
  test(`IDE-R11: Provjere list a table without a source and its empty cells at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    await openWork(page);
    const tab = page.getByRole("tab", { name: /Pregled/ });
    if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
    await tab.click();
    await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
    await page.getByRole("button", { name: "Provjere", exact: true }).click();

    const items = page.getByRole("listitem").filter({ hasText: "Broj putnika po gradu" });
    const source = items.filter({ hasText: "Tablica nema izvor" });
    const cells = items.filter({ hasText: "Praznih ćelija: 2." });
    await expect(source).toHaveCount(1);
    await expect(cells).toHaveCount(1);
    await source.scrollIntoViewIfNeeded();
    await settle(page);
    await axe(page, info, `provjera-tablice-${width}`);

    await source.getByRole("button", { name: "Nije greška" }).click();
    await expect(source).toHaveCount(0);
    await expect(cells).toHaveCount(1);
    await cells.getByRole("button", { name: "Idi na nalaz" }).click();
    await expect(page.getByRole("dialog", { name: "Svi alati pregleda" })).toHaveCount(0);
    await expect(page.locator('[data-atom="table"]').first()).toBeInViewport();
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeFocused();
  });
}
