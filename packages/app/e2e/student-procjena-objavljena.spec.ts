// NF-N-OBRAZ-STUD-WEB: the student sees the assessment the teacher published for the work, in the "Upute" view of
// Pregled; before a publication it says so and shows no level. The server is the VIZ "puno" scenario with the
// assessment route answered here; every text is invented.
import { axe } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { skipGuide } from "./fixtures/guide";
import { startWithEditorPanel } from "./open-editor-panel";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const LV = [{ label: "Početna", descriptor: "" }, { label: "Razvijena", descriptor: "Razvijeni opis." }, { label: "Cjelovita", descriptor: "Cjeloviti opis." }];
const publication = {
  id: "00000000-0000-4000-8000-000000336a02", rubricVersion: 2, selectedLevels: [{ criterionId: "tema", level: 2 }, { criterionId: "argument", level: 1 }],
  feedback: "Ogledno obrazloženje nastavnika.", replaces: "00000000-0000-4000-8000-000000336a01", publishedAt: "2026-12-10T10:00:00.000Z",
  criteria: [{ id: "tema", title: "Tema rada", levels: LV }, { id: "argument", title: "Argument", levels: LV }],
};

async function open(page: Page, answer: () => unknown) {
  const generated = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const result = generated.answer("student", req.method(), new URL(req.url()).pathname);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
  let reads = 0;
  await page.route("**/api/v1/works/*/assessment-publication", (route) => {
    expect(route.request().method()).toBe("GET");
    reads++;
    return route.fulfill({ json: { publication: answer() } });
  });
  await page.setViewportSize({ width: 1600, height: 1000 });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await page.getByRole("tab", { name: "Pregled" }).click();
  await page.getByRole("button", { name: /^Svi alati pregleda/u }).click();
  await page.getByRole("button", { name: "Upute", exact: true }).click();
  return () => reads;
}

test("before the publication the card says so and shows no level", async ({ page }, info) => {
  const reads = await open(page, () => null);
  await expect(page.getByTestId("assessment-state")).toHaveText("Procjena još nije objavljena.");
  await expect(page.getByTestId("assessment-level")).toHaveCount(0);
  expect(reads()).toBeGreaterThan(0);
  await axe(page, info, "procjena-neobjavljena");
});

test("the published levels, the explanation, the date and the mark of a correction are shown", async ({ page }, info) => {
  await open(page, () => publication);
  const levels = page.getByTestId("assessment-level");
  await expect(levels).toHaveCount(2);
  await expect(levels.first()).toContainText("Argument");
  await expect(levels.nth(1)).toContainText("Tema rada");
  await expect(levels.nth(1)).toContainText("Razina 3 od 3: Cjelovita");
  await expect(page.getByTestId("assessment-feedback")).toHaveText("Ogledno obrazloženje nastavnika.");
  await expect(page.getByTestId("assessment-published")).toContainText("10. 12. 2026.");
  await expect(page.getByTestId("assessment-corrected")).toBeVisible();
  await expect(page.getByTestId("assessment-levels")).not.toContainText(/bod|%|zbroj/i);
  await axe(page, info, "procjena-objavljena");
});

test("when the card's code does not arrive, the editor stays and the card says so", async ({ page }) => {
  let blocked = 0;
  await page.route("**/_next/static/**/*.js", async (route) => {
    const response = await route.fetch();
    const code = await response.text();
    // The card's own test id: only the part that holds the card carries it.
    if (!code.includes("assessment-published")) return route.fulfill({ response, body: code });
    blocked++;
    return route.abort();
  });
  await open(page, () => publication);
  await expect(page.getByText("Alat se nije učitao.", { exact: false }).first()).toBeVisible();
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible();
  expect(blocked).toBeGreaterThan(0);
});
