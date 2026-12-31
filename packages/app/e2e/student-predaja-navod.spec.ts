// PREDAJA-NAVOD-CVOR: a work with a source cited as a node (and a footnote and a cross reference) goes through the
// whole submission: steps 3 and 4, the confirmation, the receipt, and the editor's own dialog. The server is the VIZ
// "puno" scenario over the contract's vectors; only the text of the open work is set here. Invented data only.
import { createHash } from "node:crypto";

import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { axe } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const SOURCE = "33333333-3333-4333-8333-333333333333";
const HEADING = "8b3e2d71-6c4f-4a90-b5d2-e17f0a9c3b46";
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const citation = { type: "citation", sourceId: SOURCE, locator: "9" };
/** Eight words: a citation joins no words, and a footnote's own are not counted. */
const DOCUMENT = Buffer.from(JSON.stringify({
  schemaVersion: 3,
  sources: [{ id: SOURCE, type: "book", authors: [{ kind: "person", family: "Ogledni", given: "Autor" }], year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Ogledna naklada" }],
  nodes: [
    { id: HEADING, type: "heading", level: 1, children: [text("Ogledna analiza")] },
    { id: "9c4f3e82-7d5a-4b01-86e3-f28a1b0d4c57", type: "paragraph", children: [text("Kompostiranje"), citation, text("se širi"), { type: "footnote", text: "Ove riječi nisu dio opsega." }] },
    { id: "5f0c1e8a-3b7d-4c2e-9a61-0d4e8b2f7c13", type: "quote", children: [text("Susjedi [izvor] sudjeluju"), { type: "crossReference", targetId: HEADING }, citation] },
  ],
}));
const WORDS = "Rad ima 8 riječi";

/** The "puno" student; `cited.on` gives evidence.open.post the text above. Returns the bodies of the submissions sent. */
async function student(page: Page, cited = { on: true }) {
  const server = generatedServer("puno");
  const sent: unknown[] = [];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === "GET" && path.endsWith("/requirements")) return route.fulfill({ json: { wordRange: { min: 10, max: null } } });
    if (req.method() === "POST" && path === "/api/v1/submission/v4") sent.push(req.postDataJSON());
    const result = server.answer("student", req.method(), path, req.postData());
    if (result === "hang") return undefined;
    if (cited.on && path === "/api/v1/evidence/open" && "body" in result && typeof result.body === "string") {
      const body = { ...JSON.parse(result.body), document: DOCUMENT.toString("base64"), documentHash: createHash("sha256").update(DOCUMENT).digest("hex") };
      return route.fulfill({ ...result, body: JSON.stringify(body) });
    }
    return route.fulfill(result);
  });
  return sent;
}

const main = (page: Page) => page.locator("main");
/** Exactly the document and the revision that were read: never a text, a count or a hash. */
const SUBMITTED = { documentId: DOKUMENT_T1, revision: REVIZIJA_T1 };

for (const width of [390, 1280]) {
  test(`a work with a citation node is read on steps 3 and 4, submitted and receipted (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const sent = await student(page);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/pregled`);
    await expect(main(page).locator("[data-word-range=low]")).toContainText(WORDS);
    await axe(page, info, `navod-pregled-${width}`);
    await main(page).getByRole("button", { name: "Dalje", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}/predaja/slanje$`));
    await expect(main(page).locator("[data-word-range=low]").first()).toContainText(WORDS);
    const submit = main(page).getByRole("button", { name: "Predaj rad", exact: true });
    await expect(submit).not.toHaveAttribute("aria-disabled", "true");
    await submit.click();
    const dialog = page.getByRole("dialog", { name: "Predati rad?" });
    await expect(dialog.locator("[data-word-range=low]")).toContainText(WORDS);
    await axe(page, info, `navod-potvrda-${width}`);
    await dialog.getByRole("button", { name: "Predaj rad" }).click();
    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}/predaja/potvrda(\\?|$)`));
    await expect(main(page).getByText(/^Predano /).first()).toBeVisible();
    expect(sent).toEqual([SUBMITTED]);
  });
}

test("the editor's submission dialog reads and submits a work with a citation node", async ({ page }) => {
  const cited = { on: false };
  const sent = await student(page, cited);
  // 5-M20: the cited source counts although its list is derived; the missing chapter is a warning and holds nothing.
  await page.route("**/format-rules/v3", (route) => route.fulfill({ json: { wordMin: 10, wordMax: null, minSources: 1, requiredSections: ["Zaključak", "Literatura"], citationStyle: "fpzg", font: null, size: null, spacing: null } }));
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await skipGuide(page);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20000 });
  cited.on = true;
  await page.getByRole("banner", { name: "Zadatak i prikaz" }).getByRole("link", { name: /^Predaj rad/ }).click();
  const review = page.getByRole("dialog", { name: "Predaj rad", exact: true });
  const checks = review.getByRole("region", { name: "Provjera rada" });
  const warnings = checks.getByRole("group", { name: "Upozorenja", exact: true });
  await expect(warnings.locator('[data-severity="warn"]').filter({ hasText: WORDS })).toBeVisible();
  await expect(warnings.getByText("Nedostaje: Zaključak.")).toBeVisible();
  await expect(warnings.getByText("Broj izvora")).toHaveCount(0);
  await expect(checks.getByRole("group", { name: "Blokira predaju" })).toHaveCount(0);
  await expect(warnings.locator('[data-severity]:not([data-severity="warn"])')).toHaveCount(0);
  const proceed = review.getByRole("button", { name: "Potvrdi predaju" });
  await expect(proceed).toBeEnabled();
  await proceed.click();
  const confirm = page.getByRole("dialog", { name: "Predati rad?" });
  await expect(confirm.locator("[data-word-range=low]")).toContainText(WORDS);
  await confirm.getByRole("button", { name: "Predaj rad", exact: true }).click();
  await expect.poll(() => sent).toEqual([SUBMITTED]);
});
