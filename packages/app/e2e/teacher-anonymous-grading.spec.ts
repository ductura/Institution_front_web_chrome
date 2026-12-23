// ARH-S8c: the teacher's screens of an assignment whose names are not shown, on next start against a fake
// institution server. Invented data only; no request leaves the browser.
import { expect, test } from "./fixtures/test";
import { ASSIGNMENT, DOCUMENT, NAMES, withheldWork } from "./fixtures/withheld-work";
import { axe, setTheme } from "./a11y/check";
import { aiDeclarationMessages as declaration } from "../src/host/teacher/ai-declaration/messages.hr";
import { anonymousGradingMessages as grading } from "../src/host/teacher/anonymous-grading/messages.hr";
import { merlinMessages as merlin } from "../src/host/teacher/merlin/messages.hr";
import { n07Messages as receipt } from "../src/host/teacher/n07/messages.hr";
import { eventLogMessages as log } from "../src/host/teacher/review/event-log/messages.hr";
import { historyText as history } from "../src/host/teacher/submissions/history/messages.hr";

const submissions = `/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/predaje`;
const work = `/aplikacija/nastavnik/rad/${DOCUMENT}`;

test("the submissions carry a code instead of a name, and the names come back after the confirmed step", async ({ page }, info) => {
  const seen = await withheldWork(page);
  await page.goto(submissions);
  const section = page.getByRole("region", { name: grading.title });
  await expect(section).toContainText(grading.state.hidden);
  await expect(page.getByText(/^Šifra /).first()).toBeVisible();
  for (const name of NAMES) await expect(page.getByText(name)).toHaveCount(0);
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `anonimno-predaje-${theme}`);
  }
  await section.getByRole("button", { name: grading.actions.reveal }).click();
  await expect(section).toContainText(grading.confirm.reveal[0]);
  await expect(section.getByRole("button", { name: grading.actions.cancel })).toBeFocused();
  expect(seen.reveals).toBe(0);
  const before = seen.lists;
  await section.getByRole("button", { name: grading.actions.reveal }).click();
  await expect(section.getByRole("status")).toHaveText(grading.done.reveal);
  for (const name of NAMES) await expect(page.getByText(name).first()).toBeVisible();
  await expect(page.getByText(/^Šifra /)).toHaveCount(0);
  expect(seen.reveals).toBe(1);
  expect(seen.lists).toBeGreaterThan(before);
});

test("the names cannot be asked for while a submitted work has no published grade", async ({ page }) => {
  await withheldWork(page, { ungraded: 2 });
  await page.goto(submissions);
  const section = page.getByRole("region", { name: grading.title });
  await expect(section).toContainText(grading.waiting(2));
  await expect(section.getByRole("button", { name: grading.actions.reveal })).toHaveCount(0);
});

test("the receipt page says when the receipt opens and offers no PDF", async ({ page }, info) => {
  const seen = await withheldWork(page);
  await page.goto(`${work}/predaja`);
  await expect(page.getByText(receipt.withheldBody)).toBeVisible();
  await expect(page.getByText(receipt.withheldAttachments)).toBeVisible();
  await expect(page.getByRole("button", { name: /PDF/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /PDF/ })).toHaveCount(0);
  await expect(page.locator('[data-part="withheld-declaration"]')).toContainText(declaration.withheldText);
  expect(seen.receiptPdf).toBe(0);
  for (const theme of ["light", "dark"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `anonimno-potvrda-${theme}`);
  }
});

test("the review opens for such a work, with its declaration and its event log", async ({ page }, info) => {
  await withheldWork(page);
  await page.goto(`${work}/pregled?kartica=izjava`);
  await expect(page.locator('[data-part="withheld-declaration"]')).toContainText(declaration.withheldText);
  await axe(page, info, "anonimno-izjava");
  await page.goto(`${work}/pregled?kartica=podrijetlo`);
  const events = page.locator('[data-part="event-log"]');
  await expect(events).toHaveAttribute("data-signature", "withheld");
  await expect(events).toContainText(log.signatureWithheld);
  await axe(page, info, "anonimno-zapisnik");
});

test("the submission history lists its entries without a time, and the Merlin page says that the file holds no names", async ({ page }, info) => {
  await withheldWork(page);
  await page.goto(submissions);
  await page.getByRole("button", { name: /^Povijest predaja: / }).first().click();
  const entries = page.getByRole("list", { name: history.caption }).locator("li[data-event]");
  await expect(entries.first()).toBeVisible();
  for (const entry of await entries.all()) await expect(entry).not.toContainText(/20\d\d/);
  await expect(page.getByText(history.withheldNote)).toBeVisible();
  await axe(page, info, "anonimno-povijest");
  await page.goto(`/aplikacija/nastavnik/zadatak/${ASSIGNMENT}/merlin`);
  await expect(page.getByTestId("merlin-personal-data")).toHaveText(merlin.noPersonalData);
  await expect(page.getByText(merlin.submittedNoTime, { exact: true }).first()).toBeVisible();
  await axe(page, info, "anonimno-merlin");
});
