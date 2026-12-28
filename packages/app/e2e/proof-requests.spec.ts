import { startWithEditorPanel } from "./open-editor-panel";
import { NOTICE_TEMPLATE_VERSION } from "../../../src/components/student/obavijest/notice-fingerprint";
// ED-15 (NF2-P8, P2-10b): the proofs the mentor asked for, at the top of the Izvori card, read from
// student.source-proof-requests.get. Invented assignment, invented server: loading, an error with
// "Pokušaj ponovno", none asked, all attached and open requests with their deadline.
import { axe, hiddenFocus, setTheme } from "./a11y/check";

import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c15";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d15";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

const notice = {
  assignmentId: ID, versionNo: 1, templateVersion: NOTICE_TEMPLATE_VERSION, title: "Ogledni esej o starim kartama",
  instructions: "Opišite oglednu kartu.", workType: "essay", opensAt: "2025-11-02T08:00:00.000Z",
  dueAt: "2099-12-15T22:59:00.000Z", aiPolicy: "not_allowed", aiPurposes: [], evidenceProfile: "basic",
  wordMin: 500, wordMax: 1500, readAt: null, acknowledgedAt: "2025-11-03T09:20:00.000Z",
};

const request = (n: number, closedAt: string | null, dueAt: string, instruction = `Ogledna uputa ${n}: priložite stranicu s navodom.`) => ({
  id: `0000000${n}-1111-4222-8333-444455556666`, sourceId: `0000000${n}-aaaa-4bbb-8ccc-ddddeeeeffff`,
  instruction, dueAt, createdAt: "2026-11-20T09:00:00.000Z", closedAt,
});

type Reply = { status: number; json: unknown } | "hang";
/** What the server answers now; a test changes it, since every mount of the block reads again. */
type Answer = { now: Reply };

async function server(page: Page, answer: Answer) {
  const asked: string[] = [];
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "f".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: notice.title, dueAt: notice.dueAt, noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route(`**/api/v1/student/assignments/${ID}/notice`, (route) => route.fulfill({ json: notice }));
  await page.route(`**/api/v1/student/assignments/${ID}/source-proof-requests`, async (route) => {
    asked.push(route.request().method());
    const reply = answer.now;
    if (reply === "hang") return;
    await route.fulfill({ status: reply.status, json: reply.json });
  });
  return asked;
}

async function openSources(page: Page, now: Reply) {
  const answer: Answer = { now };
  const asked = await server(page, answer);
  await startWithEditorPanel(page);
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  const skip = page.getByRole("button", { name: "Preskoči vodič" });
  await skip.waitFor({ state: "visible", timeout: 5000 }).then(() => skip.click(), () => undefined);
  if ((page.viewportSize()?.width ?? 1280) <= 640) {
    const drawer = page.locator('[data-student-dock=""] [data-dock="sources"]');
    await drawer.focus();
    await page.keyboard.press("Enter");
  }
  const tab = page.locator("[data-panel-scroll] [role=tablist]").getByRole("tab", { name: "Izvori" });
  await tab.focus();
  await page.keyboard.press("Enter");
  // The Izvori list is drawn and the requests were asked for; the card itself shows only while something waits.
  await expect(page.getByRole("group", { name: "Opseg izvora" })).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => asked.length, { timeout: 15_000 }).toBeGreaterThan(0);
  const block = page.locator("[data-proof-requests]");
  return { block, asked, answer };
}

for (const { width, theme } of [{ width: 1280, theme: "dark" as const }, { width: 390, theme: "light" as const }]) {
  test.describe(`ED-15 Mentor traži potvrdu ${width} px, ${theme}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test("the card under the scope switch: what waits, earliest deadline first, with what to attach", async ({ page }, info) => {
      const { block } = await openSources(page, { status: 200, json: { proofRequests: [
        request(1, null, "2099-12-01T10:00:00.000Z"),
        request(2, "2026-11-21T10:00:00.000Z", "2099-11-01T10:00:00.000Z"),
        request(3, null, "2099-11-28T10:00:00.000Z"),
      ] } });
      await setTheme(page, theme);
      await expect(block).toBeVisible();
      await expect(block.locator("> b")).toHaveText("Mentor traži potvrdu");
      await expect(block.getByText("2 navoda čekaju potvrdu, priloženo 1.")).toBeVisible();
      const text = await block.innerText();
      expect(text.indexOf("Ogledna uputa 3")).toBeGreaterThan(-1);
      expect(text.indexOf("Ogledna uputa 3")).toBeLessThan(text.indexOf("Ogledna uputa 1"));
      await expect(block.getByText("rok 28. 11. 2099.")).toBeVisible();
      await axe(page, info, `proof-requests-open-${width}-${theme}`);
      expect(await hiddenFocus(page)).toEqual([]);
    });

    test("an unavailable read says so and Pokušaj ponovno asks again", async ({ page }, info) => {
      const { block, asked, answer } = await openSources(page, { status: 503, json: { error: "unavailable" } });
      await setTheme(page, theme);
      await expect(block).toHaveAttribute("role", "alert");
      await expect(block).toContainText("Zahtjeve nastavnika trenutačno nije moguće dohvatiti.");
      await axe(page, info, `proof-requests-error-${width}-${theme}`);
      const before = asked.length;
      answer.now = { status: 200, json: { proofRequests: [] } };
      const retry = block.getByRole("button", { name: "Pokušaj ponovno" });
      await retry.focus();
      await page.keyboard.press("Enter");
      await expect(block).toHaveCount(0);
      expect(asked.length).toBe(before + 1);
      expect(new Set(asked)).toEqual(new Set(["GET"]));
    });
  });
}

test.describe("ED-15 Mentor traži potvrdu, stanja", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("while the read runs and when nothing was asked there is no card", async ({ page }) => {
    const { block } = await openSources(page, "hang");
    await expect(block).toHaveCount(0);
  });

  test("all requests closed: nothing waits, no card", async ({ page }) => {
    const { block } = await openSources(page, { status: 200, json: { proofRequests: [request(1, "2026-11-21T10:00:00.000Z", "2099-11-01T10:00:00.000Z")] } });
    await expect(block).toHaveCount(0);
  });

  test("a deadline that has passed says so", async ({ page }) => {
    const { block } = await openSources(page, { status: 200, json: { proofRequests: [request(1, null, "2020-11-01T10:00:00.000Z")] } });
    await expect(block.getByText("rok je istekao 1. 11. 2020.")).toBeVisible();
    await expect(block.getByText("izvor koji više nije u radu")).toBeVisible();
  });
});

test.describe("ED-CIJELI: the proofs in the source's own row, as the prototype", () => {
  test.use({ viewport: { width: 1280, height: 900 } });

  test("no separate entry or list of proofs under the sources", async ({ page }) => {
    await openSources(page, { status: 200, json: { proofRequests: [] } });
    await expect(page.locator("[data-source-extras]")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Potvrde iz izvora" })).toHaveCount(0);
    // The notebook stays in the left panel (prototype tools.js); the sources tab has none.
    await expect(page.locator("[data-panel-scroll]").getByText("Bilježnica izvora")).toHaveCount(0);
  });
});