// E12: the sources can be looked up in the catalogues before the submission, on step 3 and in the editor's window. The
// catalogues are asked only on the button, and a source that was not found holds neither "Dalje" nor "Predaj rad".
// The server is the VIZ "puno" scenario; the text, the sources and the answers are invented.
import { createHash } from "node:crypto";

import type { Locator } from "@playwright/test";

import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { DOKUMENT_T1, REVIZIJA_T1 } from "../test-fakes/viz-predaja";
import { axe, setTheme } from "./a11y/check";
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const FOUND = "33333333-3333-4333-8333-333333333333";
const INVENTED = "44444444-4444-4444-8444-444444444444";
const book = (id: string, family: string, title: string) =>
  ({ id, type: "book", authors: [{ kind: "person", family, given: "Autor" }], year: 2020, title, place: "Zagreb", publisher: "Ogledna naklada" });
const DOCUMENT = Buffer.from(JSON.stringify({
  schemaVersion: 3,
  sources: [book(FOUND, "Ogledni", "Ogledna knjiga"), book(INVENTED, "Izmišljeni", "Izmišljena knjiga")],
  nodes: [{ id: "9c4f3e82-7d5a-4b01-86e3-f28a1b0d4c57", type: "paragraph", children: [
    { type: "text", text: "Kompostiranje se širi", marks: [] }, { type: "citation", sourceId: FOUND, locator: "9" },
    { type: "text", text: " među susjedima", marks: [] }, { type: "citation", sourceId: INVENTED, locator: "4" },
  ] }],
}));

async function student(page: Page, cited = { on: true }) {
  const server = generatedServer("puno");
  const sent: unknown[] = [];
  const asked: (string | null)[] = [];
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === "/api/v1/citations/verify-existence") {
      const title = url.searchParams.get("title");
      asked.push(title);
      return route.fulfill({ json: title === "Ogledna knjiga" ? { verdict: "found", matchedTitle: title } : { verdict: "not-found" } });
    }
    if (req.method() === "POST" && url.pathname === "/api/v1/submission/v4") sent.push(req.postDataJSON());
    const result = server.answer("student", req.method(), url.pathname, req.postData());
    if (result === "hang") return undefined;
    if (cited.on && url.pathname === "/api/v1/evidence/open" && "body" in result && typeof result.body === "string") {
      const body = { ...JSON.parse(result.body), document: DOCUMENT.toString("base64"), documentHash: createHash("sha256").update(DOCUMENT).digest("hex") };
      return route.fulfill({ ...result, body: JSON.stringify(body) });
    }
    return route.fulfill(result);
  });
  return { sent, asked };
}

/** Opens the check, asks the catalogues and reads that one of the two sources was not found. */
async function lookUp(scope: Locator, asked: readonly unknown[]) {
  const check = scope.locator("[data-source-check]");
  await check.getByText("Provjera izvora u katalozima").click();
  await expect(check).toContainText("Tekst rada i podaci o vama ne šalju se.");
  expect(asked).toEqual([]);
  await check.getByRole("button", { name: "Provjeri izvore" }).click();
  await expect(check.getByRole("status")).toHaveText("Izvora 2: pronađeno 1, nije pronađeno 1.");
  await expect(check.getByRole("listitem").first()).toContainText("Izmišljena knjiga");
  await expect(check.getByRole("listitem").first()).toContainText("Nije pronađen, provjerite sami");
  await expect(check).toContainText("Ako izvor nije pronađen, to ne znači da ne postoji.");
  expect(await check.evaluate((el) => [el, document.documentElement].map((e) => e.scrollWidth - e.clientWidth))).toEqual([0, 0]);
  return check;
}

for (const [width, height] of [[1440, 900], [820, 1180], [390, 844]] as const) {
  test(`step 3 looks up the sources and a source not found leaves "Dalje" open (${width} px)`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    const { asked } = await student(page);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}/predaja/pregled`);
    const main = page.locator("main");
    const check = await lookUp(main, asked);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `provjera-izvora-korak-${width}-${theme}`);
      await check.scrollIntoViewIfNeeded();
      if (process.env.SNIMKE_E12) await page.screenshot({ path: `${process.env.SNIMKE_E12}/korak-3-${width}-${theme}.png` });
    }
    const next = main.getByRole("button", { name: "Dalje", exact: true });
    await expect(next).not.toHaveAttribute("aria-disabled", "true");
    await next.click();
    await expect(page).toHaveURL(new RegExp(`/student/radni-prostor/${T1}/predaja/slanje$`));
  });

  test(`the editor's window looks up the sources and still submits the work (${width} px)`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    const cited = { on: false };
    const { sent, asked } = await student(page, cited);
    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    await skipGuide(page);
    await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
    cited.on = true;
    await page.getByRole("banner", { name: "Zadatak i prikaz" }).getByRole("link", { name: /^Predaj rad/ }).click();
    const review = page.getByRole("dialog", { name: "Predaj rad", exact: true });
    const check = await lookUp(review, asked);
    for (const theme of ["light", "dark"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `provjera-izvora-prozor-${width}-${theme}`);
      await check.scrollIntoViewIfNeeded();
      if (process.env.SNIMKE_E12) await page.screenshot({ path: `${process.env.SNIMKE_E12}/prozor-${width}-${theme}.png` });
    }
    await review.getByRole("button", { name: "Potvrdi predaju" }).click();
    await page.getByRole("dialog", { name: "Predati rad?" }).getByRole("button", { name: "Predaj rad", exact: true }).click();
    await expect.poll(() => sent).toEqual([{ documentId: DOKUMENT_T1, revision: REVIZIJA_T1 }]);
  });
}
