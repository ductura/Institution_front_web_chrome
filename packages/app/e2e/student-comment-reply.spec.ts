// IDE-T2: on a phone the mentor's comment is answered without the editor. Invented work, comment and server.
import { expect, test } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c5d";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d3e";
const DOC = "izmisljeni-rad-vrtovi";
const THREAD = "5d1b2c3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";
const stamp = "2026-11-20T10:00:00.000Z";

test("a phone answers the mentor's comment over collaboration.comments.post", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const replies: unknown[] = [];
  const uuid = (n: number) => `5d1b2c3e-4f5a-4b6c-8d7e-${String(n).padStart(12, "0")}`;
  const row = (position: number, authorRole: "teacher" | "student", body: string) => ({
    threadId: THREAD, commentId: uuid(position), position, authorRole, isOwn: authorRole === "student", body, state: "open",
    anchor: null, place: position === 1 ? { type: "title", quote: "Vrtovi u gradu" } : null, createdWindow: stamp, deletedWindow: null,
  });
  const rows = [row(1, "teacher", "Objasni kako si odabrala vrtove koje uspoređuješ.")];
  await page.route("**/api/v1/**", (route) => route.fulfill({ status: 404, json: { code: "not_found" } }));
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "c".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route("**/api/v1/student/works", (route) => route.fulfill({
    json: { works: [{
      workId: DOC, assignmentId: ID, assignmentTitle: "Ogledni seminar o gradskim vrtovima", courseId: COURSE, courseName: "Ogledni kolegij",
      state: "in_progress", revision: 3, submittedAt: null, noticeChangedSinceSeen: false, academicYear: "2026/2027", dueAt: "2099-12-15T22:59:00.000Z", language: "hr",
    }] },
  }));
  let expired = false;
  await page.route("**/api/v1/comments/*", async (route) => {
    if (expired && route.request().url().endsWith("/reply")) return route.fulfill({ status: 401, json: { code: "unauthenticated" } });
    const body = route.request().postDataJSON() as { body?: string };
    if (route.request().url().endsWith("/reply")) {
      replies.push(body);
      rows.push(row(rows.length + 1, "student", body.body!));
    }
    await route.fulfill({ json: route.request().url().endsWith("/list") ? { comments: rows } : { id: uuid(rows.length) } });
  });

  await page.goto(`/aplikacija/student/radni-prostor/${ID}/komentari`);
  await expect(page.getByRole("heading", { level: 1, name: "Komentari mentora" })).toBeVisible();
  await page.getByRole("textbox", { name: "Vaš odgovor" }).fill("Odabrala sam vrtove iz tri različite četvrti.");
  await page.getByRole("button", { name: "Pošalji" }).click();
  await expect(page.getByText("Odgovor je poslan.")).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, scale: "device" });
  expect(replies).toEqual([{ threadId: THREAD, body: "Odabrala sam vrtove iz tri različite četvrti." }]);
  await expect(page.getByRole("textbox", { name: "Vaš odgovor" })).toHaveValue("");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // The session ran out: what was typed is offered again after the next sign-in.
  expired = true;
  await page.getByRole("textbox", { name: "Vaš odgovor" }).fill("Četvrti su različite po gustoći.");
  await page.getByRole("button", { name: "Pošalji" }).click();
  await page.waitForURL("**/api/v1/auth/login**");
  await page.goto(`/aplikacija/student/radni-prostor/${ID}/komentari`);
  await expect(page.getByRole("textbox", { name: "Vaš odgovor" })).toHaveValue("");
  await page.getByRole("button", { name: "Vrati" }).click();
  await expect(page.getByRole("textbox", { name: "Vaš odgovor" })).toHaveValue("Četvrti su različite po gustoći.");
});
