// FUN-BANKA-WEB-STRANICA: the teacher's own comment bank on /nastavnik/banka-komentara, without opening a work.
// Add, edit, remove after a confirmation, "n od 200", a failed read said as unavailable; axe at 1250 and 400 px.
// The institution server is faked per test (page.route, stateful); invented text only.
import AxeBuilder from "@axe-core/playwright";
import type { Locator } from "@playwright/test";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const id = (n: number) => `7d3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c${String(n).padStart(2, "0")}`;
type Entry = { category?: "language" | "structure" | "content" | "citation" | null; id: string; kind: "must" | "sugg" | "q" | "praise"; text: string; label: string | null; createdAt: string };

async function teacher(page: Page, { read = "ok" as "ok" | "fail", entries = [
  { id: id(1), kind: "must", text: "Navedite izvor ove tvrdnje.", label: "Izvor", createdAt: "2026-11-01T10:00:00.000Z" },
  { id: id(2), kind: "praise", text: "Jasno izložena teza.", label: null, createdAt: "2026-11-02T10:00:00.000Z" },
] as Entry[] } = {}) {
  const held = [...entries];
  await page.route("**/api/v1/me", (route) => route.fulfill(json({
    role: "teacher", displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  })));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses: [] })));
  await page.route("**/api/v1/teacher/comment-bank", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as { text: string; kind: Entry["kind"]; label?: string | null; category?: Entry["category"] };
      const entry: Entry = { id: id(10 + held.length), kind: body.kind, text: body.text, category: body.category ?? null, label: body.label ?? null, createdAt: "2026-11-03T10:00:00.000Z" };
      held.push(entry);
      return route.fulfill(json({ id: entry.id, createdAt: entry.createdAt }, 201));
    }
    return read === "fail" ? route.fulfill(json({ code: "unavailable" }, 500)) : route.fulfill(json({ entries: held }));
  });
  await page.route("**/api/v1/teacher/comment-bank/*", async (route) => {
    const entryId = route.request().url().split("/").pop();
    const at = held.findIndex((e) => e.id === entryId);
    if (at < 0) return route.fulfill(json({ code: "not_found" }, 404));
    if (route.request().method() === "DELETE") held.splice(at, 1);
    else {
      const body = route.request().postDataJSON() as { text: string; kind: Entry["kind"]; label?: string | null; category?: Entry["category"] };
      held[at] = { ...held[at]!, text: body.text, kind: body.kind, category: body.category ?? null, label: body.label ?? null };
    }
    return route.fulfill({ status: 204 });
  });
  return held;
}

/** Edit and remove live behind the row's "Više" button. */
async function choose(page: Page, row: Locator, name: string) {
  await row.getByRole("button", { name: /^Više/ }).click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

async function axe(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  return results.violations.filter((v) => BLOCKING.includes(v.impact ?? "")).map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test("the teacher adds, edits and removes an entry without opening a work", async ({ page }) => {
  const held = await teacher(page);
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  await expect(page.getByRole("heading", { level: 1, name: "Banka komentara" })).toBeVisible();
  await expect(page.getByTestId("banka-broj")).toContainText("2 od 200");

  await page.getByRole("button", { name: "Novi unos" }).click();
  await page.getByLabel("Tekst unosa").fill("Ogledni novi komentar.");
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(page.getByTestId("banka-unos").filter({ hasText: "Ogledni novi komentar." })).toHaveCount(1);
  await expect(page.getByTestId("banka-broj")).toContainText("3 od 200");
  expect(held.map((e) => e.text)).toContain("Ogledni novi komentar.");

  await choose(page, page.getByTestId("banka-unos").filter({ hasText: "Jasno izložena teza." }), "Uredi");
  await page.getByLabel("Tekst unosa").fill("Teza je jasno izložena.");
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(page.getByTestId("banka-unos").filter({ hasText: "Teza je jasno izložena." })).toHaveCount(1);
  expect(held.map((e) => e.text)).toContain("Teza je jasno izložena.");

  await choose(page, page.getByTestId("banka-unos").filter({ hasText: "Ogledni novi komentar." }), "Ukloni");
  await expect(page.getByRole("dialog", { name: "Ukloniti unos iz banke?" })).toBeVisible();
  await page.getByRole("button", { name: "Odustani" }).click();
  await expect(page.getByTestId("banka-unos")).toHaveCount(3);
  await choose(page, page.getByTestId("banka-unos").filter({ hasText: "Ogledni novi komentar." }), "Ukloni");
  await page.getByRole("button", { name: "Ukloni unos" }).click();
  await expect(page.getByTestId("banka-unos")).toHaveCount(2);
  await expect(page.getByTestId("banka-broj")).toContainText("2 od 200");
  expect(held.map((e) => e.text)).not.toContain("Ogledni novi komentar.");
});

test("categories survive edits and reload at phone width without input zoom", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const held = await teacher(page);
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  const rows = page.getByTestId("banka-unos");
  await page.getByRole("button", { name: "Novi unos" }).click();
  await page.getByLabel("Tekst unosa").fill("Provjerite odlomke.");
  await page.getByLabel("Kategorija unosa").selectOption("structure");
  expect(await page.getByTestId("banka-stranica").locator("input:visible,select:visible,textarea:visible").evaluateAll(fields =>
    fields.map(field => parseFloat(getComputedStyle(field).fontSize)).every(size => size >= 16))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(rows).toHaveCount(3);
  expect(held[2]?.category).toBe("structure");
  await page.reload();
  await page.getByLabel("Filtriraj po kategoriji").selectOption("structure");
  await expect(rows).toHaveCount(1);
  await choose(page, rows, "Uredi");
  await expect(page.getByLabel("Kategorija unosa")).toHaveValue("structure");
  await page.getByLabel("Kategorija unosa").selectOption("");
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(rows).toHaveCount(0);
  expect(held[2]?.category).toBeNull();
  await page.getByLabel("Filtriraj po kategoriji").selectOption("none");
  await expect(rows).toHaveCount(3);
});

test("search and kind filter narrow the list", async ({ page }) => {
  await teacher(page);
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  await page.getByRole("searchbox", { name: "Pretraži banku" }).fill("izvor");
  await expect(page.getByTestId("banka-unos")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Pretraži banku" }).fill("");
  await page.getByRole("button", { name: /^Pohvala/ }).click();
  await expect(page.getByTestId("banka-unos")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Pretraži banku" }).fill("nepostojece");
  await expect(page.getByTestId("banka-nema")).toBeVisible();
});

test("an entry already gone on the server leaves the list without it", async ({ page }) => {
  const held = await teacher(page);
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  await expect(page.getByTestId("banka-unos")).toHaveCount(2);
  held.splice(0, 1);
  await choose(page, page.getByTestId("banka-unos").first(), "Ukloni");
  await page.getByRole("button", { name: "Ukloni unos" }).click();
  // The client answers a 404 on remove as it does any answer the entry is gone by; the list ends without it either way.
  await expect(page.getByTestId("banka-unos")).toHaveCount(1);
  await expect(page.getByText("Navedite izvor")).toHaveCount(0);
});

test("a failed read says unavailable with a retry button, never an empty bank", async ({ page }) => {
  await teacher(page, { read: "fail" });
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  await expect(page.getByText("Banka komentara trenutačno nije dostupna.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pokušaj ponovno" })).toBeVisible();
  await expect(page.getByTestId("banka-prazno")).toHaveCount(0);
});

for (const width of [1250, 400]) {
  test(`axe: comment bank page, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await teacher(page);
    await page.goto("/aplikacija/nastavnik/banka-komentara");
    await expect(page.getByTestId("banka-unos")).toHaveCount(2);
    expect(await axe(page)).toEqual([]);
    const more = page.getByTestId("banka-unos").first().getByRole("button", { name: /^Više/ });
    await more.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem", { name: "Uredi" })).toBeFocused();
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(more).toBeFocused();
    await page.getByRole("button", { name: "Novi unos" }).click();
    await expect(page.getByTestId("banka-obrazac")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
