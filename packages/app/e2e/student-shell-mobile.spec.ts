// STU-R07 / P-13: from 641 to 799 px the shell is the narrow rail (DIZ-TRAKA-TABLET): the bell is on it and "Odjava" is
// one press of the avatar away; one button per E-2 row.
// The student phone dock keeps five touch targets in one row. Profil opens the account sheet.
import { expect, test, type Page } from "./fixtures/test";
import { openAccountMenu } from "./rail-izbornik";
import { me } from "./fixtures/me";

const ID = "6e2f3a41-5b6c-4d7e-8f90-a1b2c3d4e5f7";

async function open(page: Page, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.route("**/api/v1/me", (route) => route.fulfill({ json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" } }) }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d1f", name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "not_started" }] },
  }));
  // STU-PLAN-WEB: Moj plan is kept on the server; an in-memory plan by the contract (whole list, version, 409).
  let plan = { steps: [] as unknown[], stateVersion: "0" };
  await page.route(`**/api/v1/student/assignments/${ID}/plan`, async (route) => {
    if (route.request().method() === "PUT") {
      const body = route.request().postDataJSON() as { expectedStateVersion: string; steps: unknown[] };
      if (body.expectedStateVersion !== plan.stateVersion) return route.fulfill({ status: 409, json: { code: "conflict" } });
      plan = { steps: body.steps, stateVersion: String(Number(plan.stateVersion) + 1) };
    }
    return route.fulfill({ json: plan });
  });
  await page.goto("/aplikacija/student/moji-zadaci");
}

test("at 700 px the rail has the bell and Odjava under the avatar, with no drawer", async ({ page }) => {
  await open(page, 700);
  await expect(page.getByRole("button", { name: "Izbornik" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Obavijesti/ })).toBeVisible();
  await openAccountMenu(page);
  await expect(page.getByRole("button", { name: "Odjava", exact: true })).toBeVisible();
});

test("at 390 px one row: the bell, the current page and Profil; Odjava under Profil; a row opens and closes its task", async ({ page }) => {
  await open(page, 390);
  const dock = page.getByRole("navigation", { name: "Studentska navigacija" });
  const menu = dock.getByRole("button", { name: "Profil", exact: true });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("button", { name: /^Obavijesti/ })).toBeVisible();
  await expect(dock.getByRole("link", { name: "Zadaci", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Odjava", exact: true })).toBeHidden();
  await expect(page.getByRole("link", { name: "Kako Ductura radi" })).toBeHidden();
  // Measure the interactive row independently of the dock's outer padding and border.
  const cells = dock.getByRole("link", { name: /^(Zadaci|Kolegiji)$/ })
    .or(dock.getByRole("button", { name: /^(Radni prostor$|Obavijesti|Profil$)/ }));
  await expect(cells).toHaveCount(5);
  const boxes = await cells.evaluateAll(items => items.map(item => {
    const { top, bottom, width, height } = item.getBoundingClientRect();
    return { top, bottom, width, height };
  }));
  expect(Math.max(...boxes.map(b => b.bottom)) - Math.min(...boxes.map(b => b.top))).toBeLessThanOrEqual(57);
  for (const box of boxes) expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  const row = page.getByRole("listitem").filter({ hasText: "Ogledni seminar" });
  // The task opens under its own row, with one action, and closes with the same press.
  const toggle = row.locator("button[id^='mz-']");
  const task = page.getByRole("region", { name: "Odabrani zadatak" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(task).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(row.getByRole("link")).toHaveCount(1);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(task).toHaveCount(0);
  await toggle.press("Enter");
  // A phone shows the summary and the action; the steps wait for a tap.
  await task.getByRole("button", { name: "Više o zadatku" }).click();
  await task.getByRole("button", { name: "Dodaj korake" }).click();
  await expect(row.getByLabel("Novi korak")).toBeFocused();
  await task.getByRole("button", { name: "Gotovo", exact: true }).click();
  await expect(row.getByLabel("Novi korak")).toHaveCount(0);
  await menu.click();
  await expect(page.getByRole("link", { name: "Moj profil", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Odjava", exact: true })).toBeVisible();
});

test("a long plan step leaves the date and remove controls accessible on a small phone", async ({ page }) => {
  await open(page, 320);
  const row = page.getByRole("listitem").filter({ hasText: "Ogledni seminar" }).first();
  const toggle = row.locator("button[id^='mz-']");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await row.getByRole("button", { name: "Više o zadatku" }).click();
  await row.getByRole("button", { name: "Dodaj korake" }).click();
  const input = row.getByLabel("Novi korak");
  const task = "Provjeriti sve bilješke i izvore za završni dio seminara";
  await input.fill(task);
  await input.press("Enter");
  const label = row.getByText(task, { exact: true });
  const date = row.getByLabel("Dan rada za korak: " + task);
  const remove = row.getByRole("button", { name: "Ukloni korak: " + task });
  await expect(date).toBeVisible();
  const [textBox, dateBox, removeBox] = await Promise.all([label.boundingBox(), date.boundingBox(), remove.boundingBox()]);
  expect(textBox!.y + textBox!.height).toBeLessThanOrEqual(dateBox!.y);
  expect(dateBox!.x + dateBox!.width).toBeLessThanOrEqual(removeBox!.x);
  expect(removeBox!.x + removeBox!.width).toBeLessThanOrEqual(320);
  expect(Math.min(dateBox!.height, removeBox!.height)).toBeGreaterThanOrEqual(44);
  await remove.click();
  await expect(input).toBeFocused();
});

test("the task list keeps its normal density on phones and tablets and honours explicit spacing", async ({ page }) => {
  await open(page, 390);
  const row = page.locator("#mz-" + ID);
  for (const width of [390, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(row).toHaveCSS("min-height", "52px");
    await expect(row).toHaveAttribute("aria-expanded", "false");
    const display = page.getByRole("button", { name: "Prikaz", exact: true });
    await display.click();
    const more = page.locator("details").filter({ has: page.locator("summary", { hasText: "Dodatne postavke" }) });
    if (await more.getAttribute("open") === null) await more.locator("summary").click();
    const spacing = more.getByLabel("Razmak redaka");
    for (const [label, padding] of [["Zbijeno", "4px"], ["Prostrano", "20px"], ["Srednje", "5px"]] as const) {
      await spacing.selectOption({ label });
      await expect(row).toHaveCSS("padding-top", padding);
    }
    await page.keyboard.press("Escape");
    await expect(display).toBeFocused();
  }
});
