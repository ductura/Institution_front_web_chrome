// FUN-BANKA-WEB-STRANICA: the teacher's own comment bank on /nastavnik/banka-komentara, without opening a work.
// Add, edit, remove after a confirmation, "n od 200", a failed read said as unavailable; axe at 1250 and 400 px.
// Sharing with a course: own and colleagues' entries, the end of sharing and the server's refusal of a course.
// The institution server is faked per test (page.route, stateful); invented text only.
import AxeBuilder from "@axe-core/playwright";
import type { Locator } from "@playwright/test";

import { BLOCKING, WCAG_TAGS } from "./a11y/check";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const id = (n: number) => `7d3b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c${String(n).padStart(2, "0")}`;
type Entry = { category?: "language" | "structure" | "content" | "citation" | null; id: string; kind: "must" | "sugg" | "q" | "praise"; text: string; label: string | null; createdAt: string; sharedCourseId?: string | null; mine?: boolean };

type Sent = { text: string; kind: Entry["kind"]; label?: string | null; category?: Entry["category"]; sharedCourseId?: string | null };
const COURSE = { taught: id(81), alsoTaught: id(82), notTaught: id(83) };
const course = (courseId: string, name: string) => ({ id: courseId, name, academicYear: "2026/2027", aiPolicy: "partially_allowed", assignments: [] });

/**
 * As server contract 1.414.0 answers: sharing fields and colleagues' entries only on a read that asks for them, a
 * write that leaves the course out keeps it, and a course outside `accepts` is refused with its reason.
 */
async function teacher(page: Page, { read = "ok" as "ok" | "fail", entries = [
  { id: id(1), kind: "must", text: "Navedite izvor ove tvrdnje.", label: "Izvor", createdAt: "2026-11-01T10:00:00.000Z" },
  { id: id(2), kind: "praise", text: "Jasno izložena teza.", label: null, createdAt: "2026-11-02T10:00:00.000Z" },
] as Entry[], courses = [] as ReturnType<typeof course>[], accepts = undefined as string[] | undefined } = {}) {
  const held = [...entries];
  const refused = (body: Sent) => typeof body.sharedCourseId === "string" && !(accepts ?? courses.map((c) => c.id)).includes(body.sharedCourseId);
  const notTaught = json({ error: "invalid_input", reason: "course_not_taught" }, 422);
  await page.route("**/api/v1/me", (route) => route.fulfill(json(me({
    roles: ["teacher"], displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
  }))));
  await page.route("**/api/v1/teacher/courses", (route) => route.fulfill(json({ courses })));
  await page.route("**/api/v1/teacher/comment-bank", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON() as Sent;
      if (refused(body)) return route.fulfill(notTaught);
      const entry: Entry = { id: id(10 + held.length), kind: body.kind, text: body.text, category: body.category ?? null, label: body.label ?? null, createdAt: "2026-11-03T10:00:00.000Z", sharedCourseId: body.sharedCourseId ?? null };
      held.push(entry);
      return route.fulfill(json({ id: entry.id, createdAt: entry.createdAt }, 201));
    }
    if (read === "fail") return route.fulfill(json({ code: "unavailable" }, 500));
    if (route.request().headers()["prefer"] === "include-shared-entries") {
      return route.fulfill(json({ entries: held.map((e) => ({ ...e, sharedCourseId: e.sharedCourseId ?? null, mine: e.mine ?? true })) }));
    }
    return route.fulfill(json({ entries: held.filter((e) => e.mine !== false).map(({ sharedCourseId: _course, mine: _mine, ...old }) => old) }));
  });
  await page.route("**/api/v1/teacher/comment-bank/*", async (route) => {
    const entryId = route.request().url().split("/").pop();
    const at = held.findIndex((e) => e.id === entryId);
    if (at < 0) return route.fulfill(json({ code: "not_found" }, 404));
    if (route.request().method() === "DELETE") held.splice(at, 1);
    else {
      const body = route.request().postDataJSON() as Sent;
      if (refused(body)) return route.fulfill(notTaught);
      held[at] = { ...held[at]!, text: body.text, kind: body.kind, category: body.category ?? null, label: body.label ?? null, ...(body.sharedCourseId === undefined ? {} : { sharedCourseId: body.sharedCourseId }) };
    }
    return route.fulfill({ status: 204 });
  });
  return held;
}

/** Edit and remove live behind the row's "Više" button. */
async function choose(row: Locator, name: string) {
  await row.getByRole("button", { name: /^Više/ }).click();
  await row.getByRole("button", { name, exact: true }).click();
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

  await choose(page.getByTestId("banka-unos").filter({ hasText: "Jasno izložena teza." }), "Uredi");
  await page.getByLabel("Tekst unosa").fill("Teza je jasno izložena.");
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(page.getByTestId("banka-unos").filter({ hasText: "Teza je jasno izložena." })).toHaveCount(1);
  expect(held.map((e) => e.text)).toContain("Teza je jasno izložena.");

  await choose(page.getByTestId("banka-unos").filter({ hasText: "Ogledni novi komentar." }), "Ukloni");
  await expect(page.getByRole("dialog", { name: "Ukloniti unos iz banke?" })).toBeVisible();
  await page.getByRole("button", { name: "Odustani" }).click();
  await expect(page.getByTestId("banka-unos")).toHaveCount(3);
  await choose(page.getByTestId("banka-unos").filter({ hasText: "Ogledni novi komentar." }), "Ukloni");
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
  await choose(rows, "Uredi");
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
  await choose(page.getByTestId("banka-unos").first(), "Ukloni");
  await page.getByRole("button", { name: "Ukloni unos" }).click();
  // The client answers a 404 on remove as it does any answer the entry is gone by; the list ends without it either way.
  await expect(page.getByTestId("banka-unos")).toHaveCount(1);
  await expect(page.getByTestId("banka-tekst").filter({ hasText: "Navedite izvor" })).toHaveCount(0);
  // The message names the entry that is gone.
  await expect(page.getByRole("alert").filter({ hasText: "više ne postoji u vašoj banci" })).toContainText("Navedite izvor");
});

test("a failed read says unavailable with a retry button, never an empty bank", async ({ page }) => {
  await teacher(page, { read: "fail" });
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  await expect(page.getByText("Banka komentara trenutačno nije dostupna.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Pokušaj ponovno" })).toBeVisible();
  await expect(page.getByTestId("banka-prazno")).toHaveCount(0);
});

const SHARING = {
  entries: [
    { id: id(1), kind: "must", text: "Navedite izvor ove tvrdnje.", label: "Izvor", createdAt: "2026-11-01T10:00:00.000Z", sharedCourseId: COURSE.taught },
    { id: id(2), kind: "praise", text: "Jasno izložena teza.", label: null, createdAt: "2026-11-02T10:00:00.000Z" },
    { id: id(3), kind: "sugg", text: "Ogledni prijedlog drugog nastavnika.", label: "Uvod", createdAt: "2026-11-02T11:00:00.000Z", sharedCourseId: COURSE.alsoTaught, mine: false },
  ] as Entry[],
  courses: [course(COURSE.taught, "Ogledna metodologija"), course(COURSE.alsoTaught, "Ogledni seminar")],
};

test("the teacher shares an own entry, stops sharing, and only reads a colleague's", async ({ page }) => {
  const held = await teacher(page, SHARING);
  const shared = (n: number) => held.find((e) => e.id === id(n))?.sharedCourseId ?? null;
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  const row = (text: string) => page.getByTestId("banka-unos").filter({ hasText: text });

  // A colleague's entry names the course it comes from, has nothing to press and is not in the teacher's own count.
  const theirs = row("Ogledni prijedlog drugog nastavnika.");
  await expect(theirs).toContainText("Ogledni seminar");
  await expect(theirs.getByRole("button")).toHaveCount(0);
  await expect(page.getByTestId("banka-broj")).toContainText("2 od 200");

  // Nothing is shared until the teacher chooses a course and confirms.
  const own = row("Jasno izložena teza.");
  await expect(own).not.toContainText("odijeljeno");
  await own.getByRole("button", { name: "Podijeli s kolegijem" }).click();
  await expect(own.getByLabel("Kolegij", { exact: true })).toHaveValue("");
  expect(shared(2)).toBeNull();
  await own.getByLabel("Kolegij", { exact: true }).selectOption(COURSE.alsoTaught);
  await own.getByRole("button", { name: "Podijeli", exact: true }).click();
  await expect(own).toContainText("odijeljeno s kolegijem Ogledni seminar");
  expect(shared(2)).toBe(COURSE.alsoTaught);

  // Editing the text leaves the sharing as it was.
  await choose(own, "Uredi");
  await page.getByLabel("Tekst unosa").fill("Teza je jasno izložena.");
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(row("Teza je jasno izložena.")).toContainText("odijeljeno s kolegijem Ogledni seminar");
  expect(shared(2)).toBe(COURSE.alsoTaught);

  await row("Navedite izvor").getByRole("button", { name: "Prestani dijeliti" }).click();
  await expect(row("Navedite izvor")).not.toContainText("odijeljeno");
  expect(shared(1)).toBeNull();
  await page.reload();
  await expect(row("Navedite izvor").getByRole("button", { name: "Podijeli s kolegijem" })).toBeVisible();
  await expect(row("Teza je jasno izložena.")).toContainText("odijeljeno s kolegijem Ogledni seminar");
});

test("a course the server refuses is said at the choice of course and nothing is shared", async ({ page }) => {
  // The teacher was taken off the course after this page read the courses.
  const held = await teacher(page, { ...SHARING, courses: [...SHARING.courses, course(COURSE.notTaught, "Ogledni izborni")], accepts: [COURSE.taught, COURSE.alsoTaught] });
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  const own = page.getByTestId("banka-unos").filter({ hasText: "Jasno izložena teza." });
  await own.getByRole("button", { name: "Podijeli s kolegijem" }).click();
  const choice = own.getByLabel("Kolegij", { exact: true });
  await choice.selectOption(COURSE.notTaught);
  await own.getByRole("button", { name: "Podijeli", exact: true }).click();
  await expect(own).toContainText("Unos možete podijeliti samo s kolegijem koji predajete.");
  await expect(choice).toBeFocused();
  await expect(choice).toHaveAccessibleDescription(/samo s kolegijem koji predajete/);
  await expect(own).not.toContainText("odijeljeno");
  expect(held.find((e) => e.id === id(2))?.sharedCourseId ?? null).toBeNull();
  expect(await axe(page)).toEqual([]);

  await choice.selectOption(COURSE.taught);
  await own.getByRole("button", { name: "Podijeli", exact: true }).click();
  await expect(own).toContainText("odijeljeno s kolegijem Ogledna metodologija");
});

/** Waits until the row's own motion has ended, so that places and colours are read at rest. */
const settled = (row: Locator) => row.evaluate((el) => Promise.allSettled(el.getAnimations({ subtree: true }).map((a) => a.finished)));

for (const width of [1440, 400]) {
  test(`a sharing that fails is said in the row it belongs to, far down the list, ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const entries = Array.from({ length: 25 }, (_, i): Entry => ({ id: id(50 + i), kind: "sugg", text: `Ogledni unos broj ${i + 1}.`, label: null, createdAt: "2026-11-01T10:00:00.000Z" }));
    const held = await teacher(page, { ...SHARING, entries });
    let down = true;
    await page.route("**/api/v1/teacher/comment-bank/*", (route) => (down ? route.fulfill(json({ error: "unavailable" }, 503)) : route.fallback()));
    await page.goto("/aplikacija/nastavnik/banka-komentara");
    const last = page.getByTestId("banka-unos").filter({ hasText: "Ogledni unos broj 25." });
    await last.getByRole("button", { name: "Podijeli s kolegijem: Ogledni unos broj 25." }).click();
    const choice = last.getByLabel("Kolegij", { exact: true });
    await choice.selectOption(COURSE.taught);
    await last.getByRole("button", { name: "Podijeli", exact: true }).click();
    const message = last.getByRole("alert");
    await expect(message).toHaveText("Nije poznato je li promjena spremljena na poslužitelju. Osvježite stranicu pa provjerite je li unos podijeljen.");
    await expect(message).toBeInViewport({ ratio: 1 });
    await expect(choice).toBeFocused();
    await settled(last);
    expect(await axe(page)).toEqual([]);
    expect(held.find((e) => e.id === id(74))?.sharedCourseId ?? null).toBeNull();

    down = false;
    await last.getByRole("button", { name: "Podijeli", exact: true }).click();
    await expect(last).toContainText("odijeljeno s kolegijem Ogledna metodologija");
    await expect(last.getByRole("button", { name: /^Prestani dijeliti/ })).toBeFocused();

    // Gone on the server: said, and read on, at the row that took its place.
    held.splice(held.findIndex((e) => e.id === id(74)), 1);
    await last.getByRole("button", { name: /^Prestani dijeliti/ }).click();
    const before = page.getByTestId("banka-unos").filter({ hasText: "Ogledni unos broj 24." });
    await expect(before.getByRole("alert")).toContainText("više ne postoji u vašoj banci");
    await expect(before.getByTestId("banka-tekst")).toBeFocused();
    await settled(before);
    expect(await axe(page)).toEqual([]);
  });
}

test("the first entry of an empty bank can be shared without a reload", async ({ page }) => {
  await teacher(page, { ...SHARING, entries: [] });
  await page.goto("/aplikacija/nastavnik/banka-komentara");
  await page.getByRole("button", { name: "Novi unos" }).click();
  await page.getByTestId("banka-obrazac").getByRole("textbox").first().fill("Prvi ogledni unos.");
  await page.getByRole("button", { name: "Zabilježi unos" }).click();
  await expect(page.getByRole("button", { name: "Podijeli s kolegijem: Prvi ogledni unos." })).toBeVisible();
});

for (const width of [1440, 400]) {
  test(`the row's further actions open under their button and push the next row, with motion on, ${width} px`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width, height: 900 });
    await teacher(page, SHARING);
    await page.goto("/aplikacija/nastavnik/banka-komentara");
    const rows = page.getByTestId("banka-unos");
    for (const text of ["Navedite izvor", "Jasno izložena teza."]) {
      const row = rows.filter({ hasText: text });
      const more = row.getByRole("button", { name: /^Više/ });
      const actions = row.getByRole("group", { name: /^Više/ });
      // No actions also holds before the row is there, and then there is no motion to wait for yet.
      await expect(more).toBeVisible();
      await expect(actions).toHaveCount(0);
      // The page comes in with motion of its own: the places to compare with are read once it rests.
      await settled(page.locator("body"));
      const before = (await row.boundingBox())!;
      const line = (await row.getByTestId("banka-tekst").boundingBox())!;
      await more.click();
      await expect(actions).toBeInViewport({ ratio: 1 });
      // Grown to its full height, the row holds both actions of at least 44 px below the button.
      await expect.poll(async () => (await row.boundingBox())!.height - before.height).toBeGreaterThanOrEqual(width === 400 ? 88 : 60);
      await settled(row);
      const [at, box, grown] = [(await more.boundingBox())!, (await actions.boundingBox())!, (await row.boundingBox())!];
      const words = (await row.getByTestId("banka-tekst").boundingBox())!;
      expect(Math.abs((words.y - grown.y) - (line.y - before.y))).toBeLessThanOrEqual(1);
      expect(box.y).toBeGreaterThanOrEqual(at.y + at.height - 1);
      // The shared panel keeps 4 px of its own margin; the rest is subpixel rounding.
      expect(box.y - (at.y + at.height)).toBeLessThanOrEqual(5);
      expect(Math.abs(box.x + box.width - (at.x + at.width))).toBeLessThanOrEqual(1);
      expect(box.y + box.height).toBeLessThanOrEqual(grown.y + grown.height + 1);
      expect(box.x >= words.x + words.width || box.y >= words.y + words.height).toBe(true);
      const names = await actions.getByRole("button").allTextContents();
      expect(names).toEqual(["Uredi", "Ukloni"]);
      for (const name of names) expect((await actions.getByRole("button", { name }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const next = await rows.evaluateAll((all, y) => all.map((e) => e.getBoundingClientRect().top).filter((top) => top > y + 1), grown.y);
      if (next.length > 0) expect(Math.min(...next)).toBeGreaterThanOrEqual(grown.y + grown.height - 1);
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
      await expect(actions).toHaveCount(0);
      await expect.poll(async () => Math.abs((await row.boundingBox())!.height - before.height)).toBeLessThanOrEqual(1);
    }
  });
}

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
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Uredi", exact: true })).toBeFocused();
    // The contrast is measured on the open panel, not halfway through its fade.
    await settled(page.getByTestId("banka-unos").first());
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(more).toBeFocused();
    await page.getByRole("button", { name: "Novi unos" }).click();
    await expect(page.getByTestId("banka-obrazac")).toBeVisible();
    expect(await axe(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}
