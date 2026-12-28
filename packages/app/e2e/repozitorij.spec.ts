// NF-S-REPOZITORIJ-WEB: "Pripremi za repozitorij" in the student's "Završni rad" panel after the defense. The
// server is the VIZ "puno" scenario with the thesis reads of the one work answered per test. Invented data only.
import { startWithEditorPanel } from "./open-editor-panel";
import { axe, setTheme } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { DOKUMENT_T1 } from "../test-fakes/viz-predaja";
import { generatedServer } from "./viz/server";
import { repositoryHr as t } from "../src/host/thesis/stage/repository-messages.hr";

const STAGE = (stage: string) => ({ stage, defenseAt: null, changedBy: null, changedAt: FIKSNI_DATUM, changedByPart: "mentor" });
const PACKAGE = {
  standard: "dublin-core",
  metadata: {
    title: "Ogledna tema završnog rada", creator: "Ogledni Student", advisor: "Ogledna Mentorica",
    committee: [{ name: { givenName: "Ivana", familyName: "Ogledna" }, role: "chair" }, { name: null, role: "member" }],
    date: "2026-12-01T09:00:00.000Z", type: "master_thesis", publisher: "Ogledni fakultet", language: null, subject: [], description: "Ogledni sažetak.",
  },
  licence: null,
  pdf: { filename: "rad.pdf", revision: 3, format: "pdfa-2u", pdfBase64: "JVBERi0xLjcK", outputSha256: "a".repeat(64), reportHash: "b".repeat(64) },
  gaps: ["keywords", "language", "licence"],
};

async function serve(page: Page, stage: string, pkgStatus: number, asked: string[]) {
  const server = generatedServer("puno");
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const m = req.method();
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data });
    if (m === "GET" && path === "/api/v1/student/mentored-assignments") {
      return json({ assignments: [{ id: T1, mentorshipId: "7f6e5d4c-3b2a-4190-8f7e-6d5c4b3a2901", title: "Ogledni diplomski rad", dueAt: "2027-06-15T21:59:00.000Z",
        noticeFirst: false, workType: "master_thesis", mentor: { id: "4f5a6b7c-8d9e-4f0a-9b2c-3d4e5f6a7b01", givenName: "Ogledna", familyName: "Mentorica" }, extendedDueAt: null }] });
    }
    const work = /^\/api\/v1\/works\/([^/]+)\/(.*)$/.exec(path);
    if (work && work[2]!.startsWith("repository-package")) {
      asked.push(`${m} ${work[1]}`);
      if (work[1] !== DOKUMENT_T1) return json({ code: "not_found" }, 404);
      if (pkgStatus !== 200) return json({ code: pkgStatus === 409 ? "conflict" : "unavailable" }, pkgStatus);
      return json(PACKAGE);
    }
    if (work && work[1] === DOKUMENT_T1 && m === "GET" && work[2] === "thesis-stage") return json(STAGE(stage));
    const result = server.answer("student", m, path);
    if (result === "hang") return undefined;
    return route.fulfill(result);
  });
}

async function panel(page: Page, width = 1250) {
  await page.setViewportSize({ width, height: 900 });
  await startWithEditorPanel(page);
  await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  const tab = page.getByRole("tab", { name: /^Rad/ });
  await tab.focus();
  await page.keyboard.press("Enter");
}
const section = (page: Page) => page.getByRole("region", { name: t.title });

test("before the defense the section is hidden and the package is never asked for", async ({ page }) => {
  const asked: string[] = [];
  await serve(page, "defense_scheduled", 200, asked);
  await panel(page);
  await expect(page.getByTestId("defense-at")).toBeVisible();
  await expect(section(page)).toHaveCount(0);
  expect(asked).toEqual([]);
});

test("after the defense the student prepares the package, chooses an embargo and downloads both files", async ({ page }, info) => {
  test.setTimeout(120_000);
  const asked: string[] = [];
  await serve(page, "defended", 200, asked);
  await panel(page);
  await expect(section(page)).toBeVisible();
  expect(asked).toEqual([]);
  await section(page).getByRole("button", { name: t.prepare }).click();
  await expect(section(page).getByText("Ogledna tema završnog rada")).toBeVisible();
  await expect(section(page).getByText(t.gaps.keywords)).toBeVisible();
  expect(asked).toEqual([`GET ${DOKUMENT_T1}`]);
  await section(page).getByLabel(t.accessLabel).selectOption("embargo");
  await section(page).getByRole("button", { name: t.downloadPdf }).click();
  await expect(section(page).getByText(t.problems.embargoRequired)).toBeVisible();
  await section(page).getByLabel(t.embargoLabel).fill("2027-06-01");
  const [pdf] = await Promise.all([page.waitForEvent("download"), section(page).getByRole("button", { name: t.downloadPdf }).click()]);
  expect(pdf.suggestedFilename()).toBe("rad.pdf");
  const [meta] = await Promise.all([page.waitForEvent("download"), section(page).getByRole("button", { name: t.downloadMetadata }).click()]);
  expect(meta.suggestedFilename()).toBe("metapodaci.json");
  await expect(section(page).getByText(t.how[0]!)).toBeVisible();
  for (const width of [1250]) {
    await panel(page, width);
    await section(page).getByRole("button", { name: t.prepare }).click();
    await expect(section(page).getByText("Ogledna tema završnog rada")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `repozitorij-${width}-${theme}`);
    }
  }
});

test("a package that cannot be read says so and is not shown as empty", async ({ page }) => {
  for (const [status, text] of [[503, t.unavailable], [409, t.notDefended]] as const) {
    await serve(page, "defended", status, []);
    await panel(page);
    await section(page).getByRole("button", { name: t.prepare }).click();
    await expect(section(page).getByText(text)).toBeVisible();
    await expect(page.getByTestId("repository-package")).toHaveCount(0);
    await page.unrouteAll({ behavior: "ignoreErrors" });
  }
});
