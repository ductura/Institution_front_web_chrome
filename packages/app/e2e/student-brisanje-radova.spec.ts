// ARH-D2: "Brisanje radova": a draft goes to the trash and back, a submitted work gets a deletion request and shows
// its state. Every person, course and identifier here is invented; the server is faked per test and keeps the state.
import AxeBuilder from "@axe-core/playwright";
import { setTheme } from "./a11y/check";
import { me } from "./fixtures/me";
import { expect, test, type Page } from "./fixtures/test";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const id = (n: number) => `7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c${String(n).padStart(2, "0")}`;
const DRAFT = id(1), TRASHED = id(2), SENT = id(3), PENDING = id(4), REJECTED = id(5);
const COURSE = id(90);

const work = (workId: string, n: number, assignmentTitle: string, submitted: boolean) => ({
  workId, workKind: "text", assignmentId: id(50 + n), assignmentTitle, courseId: COURSE, courseName: "Ogledni kolegij medija", academicYear: "2026/2027",
  submissions: submitted ? [{ submittedAt: "2026-11-30T09:15:00.000Z", afterDeadline: false, withdrawn: false }] : [], deletesOn: null,
});
const request = (n: number, documentId: string, state: string, decidedAt: string | null) =>
  ({ requestId: id(70 + n), documentId, reason: "Ogledni razlog.", state, createdAt: "2026-12-02T10:00:00.000Z", decidedAt });

async function student(page: Page) {
  const sent: { path: string; body: unknown }[] = [];
  let trash = [{ documentId: TRASHED, trashedAt: "2099-12-01T11:00:00.000Z", purgeAfter: "2099-12-31T11:00:00.000Z" }];
  const requests = [request(1, PENDING, "pending", null), request(2, REJECTED, "rejected", "2026-12-05T10:00:00.000Z")];
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], displayName: "Iva Ogledna", institution: { displayName: "Ogledni fakultet" } }),
  }));
  await page.route("**/api/v1/student/archive", (route) => route.fulfill({ json: { works: [
    work(DRAFT, 1, "Esej o oglednom gradu", false), work(TRASHED, 2, "Osvrt na ogledni film", false),
    work(SENT, 3, "Sažetak oglednog članka", true), work(PENDING, 4, "Izlaganje o oglednom selu", true),
    work(REJECTED, 5, "Analiza oglednog intervjua", true),
  ] } }));
  await page.route("**/api/v1/student/trash", (route) => route.fulfill({ json: { drafts: trash } }));
  await page.route("**/api/v1/student/deletion-requests", (route) => route.fulfill({ json: { requests } }));
  await page.route("**/api/v1/student/works/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const documentId = path.split("/").at(-2) ?? "";
    sent.push({ path, body: route.request().postDataJSON() });
    if (path.endsWith("/trash")) {
      const purgeAfter = "2099-12-30T11:00:00.000Z";
      trash = [...trash, { documentId, trashedAt: "2099-11-30T11:00:00.000Z", purgeAfter }];
      return route.fulfill({ json: { outcome: "trashed", purgeAfter } });
    }
    if (path.endsWith("/restore")) {
      trash = trash.filter((draft) => draft.documentId !== documentId);
      return route.fulfill({ json: { outcome: "restored" } });
    }
    requests.push(request(3, documentId, "pending", null));
    return route.fulfill({ json: { outcome: "requested", requestId: id(73) } });
  });
  return sent;
}

const list = (page: Page, name: string) => page.getByRole("list", { name });

for (const width of [400, 1440]) {
  for (const theme of ["light", "dark"] as const) {
    test(`ARH-D2: trash, restore and a deletion request (${width} px, ${theme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const sent = await student(page);
      await page.goto("/aplikacija/student/moji-radovi/brisanje");
      await expect(page.getByRole("heading", { level: 1, name: "Brisanje radova" })).toBeVisible();
      await setTheme(page, theme);
      await expect(list(page, "Koš")).toContainText("Možete ga vratiti do 31.12.2099. u 12:00");
      await expect(list(page, "Predani radovi")).toContainText("Zahtjev poslan 02.12.2026., čeka odluku ustanove");
      await expect(list(page, "Predani radovi")).toContainText("Ustanova je odbila zahtjev 05.12.2026.");
      await expect(page.getByRole("button", { name: "Zatraži brisanje: Izlaganje o oglednom selu" })).toHaveCount(0);

      // The course and the state are read apart, not as one word.
      await expect(list(page, "Koš")).toContainText("2026./27. Možete", { useInnerText: true });

      // Every row action is a target of at least 44 px and nothing scrolls sideways.
      for (const button of await page.locator("main li button").all()) {
        const box = await button.boundingBox();
        expect(box?.height).toBeGreaterThanOrEqual(44);
        expect(box?.width).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      // The trash asks first: Odustani has the focus and sends nothing.
      const move = page.getByRole("button", { name: "Premjesti u koš: Esej o oglednom gradu" });
      const confirm = page.getByRole("dialog", { name: "Premjestiti nacrt u koš?" });
      await move.click();
      await expect(confirm).toContainText("možete vratiti iz koša u roku od 30 dana. Trajno brisanje moguće je tek nakon isteka tog roka.");
      await expect(confirm.getByRole("button", { name: "Odustani" })).toBeFocused();
      expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
      await confirm.getByRole("button", { name: "Odustani" }).click();
      await expect(confirm).toHaveCount(0);
      await expect(move).toBeFocused();
      expect(sent).toEqual([]);
      await move.click();
      await confirm.getByRole("button", { name: "Premjesti u koš" }).click();
      await expect(page.getByRole("status").filter({ hasText: "je u košu" })).toBeFocused();
      await expect(list(page, "Koš")).toContainText("Esej o oglednom gradu");
      await page.getByRole("button", { name: "Vrati nacrt: Osvrt na ogledni film" }).click();
      await expect(list(page, "Nepredani nacrti")).toContainText("Osvrt na ogledni film");

      // An empty reason is not sent; Odustani closes the form without a request.
      const ask = page.getByRole("button", { name: "Zatraži brisanje: Sažetak oglednog članka" });
      await ask.click();
      await expect(ask).toHaveAttribute("aria-expanded", "true");
      // Hovered and open, the action stays plain text without a box.
      await ask.hover();
      await expect(ask).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(ask).toHaveCSS("border-top-width", "0px");
      await page.getByRole("button", { name: "Pošalji zahtjev" }).click();
      await expect(page.getByText("Upišite razlog.")).toBeVisible();
      expect((await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze()).violations).toEqual([]);
      await page.getByRole("button", { name: "Odustani" }).click();
      await expect(page.getByLabel("Razlog")).toHaveCount(0);
      await expect(ask).toBeFocused();

      await ask.click();
      await page.getByLabel("Razlog").fill("Ogledni razlog za provjeru.");
      await page.getByRole("button", { name: "Pošalji zahtjev" }).click();
      await expect(page.getByRole("status").filter({ hasText: "je poslan" })).toBeFocused();
      await expect(ask).toHaveCount(0);
      expect(sent).toEqual([
        { path: `/api/v1/student/works/${DRAFT}/trash`, body: {} },
        { path: `/api/v1/student/works/${TRASHED}/restore`, body: {} },
        { path: `/api/v1/student/works/${SENT}/deletion-requests`, body: { reason: "Ogledni razlog za provjeru." } },
      ]);
    });
  }
}

test("ARH-D2: the works page leads to the deletion page", async ({ page }) => {
  await student(page);
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({ json: { courses: [] } }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({ json: { assignments: [] } }));
  await page.goto("/aplikacija/student/moji-radovi");
  await page.getByRole("link", { name: "Brisanje radova" }).click();
  await expect(page).toHaveURL(/\/student\/moji-radovi\/brisanje$/);
  await expect(page.getByRole("heading", { level: 1, name: "Brisanje radova" })).toBeVisible();
});
