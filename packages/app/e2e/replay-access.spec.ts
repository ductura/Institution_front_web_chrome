// R-6: who opened the work stands in one line of time with the writing sessions, for the student, by keyboard.
import { test, expect } from "./fixtures/test";
import { annotatedReplay, serveReplay } from "./fixtures/replay-annotations";
import { axe, setTheme } from "./a11y/check";

const opening = (n: number, at: string, role: string, surface: string, givenName: string) => ({
  id: `5b1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c0${n}`, at, role, surface, reader: { givenName, familyName: "Ogledni" },
});

for (const width of [1440, 820, 390]) {
  test(`the student reads openings and sessions in one line at ${width}`, async ({ page }, info) => {
    const { path, sessions } = await serveReplay(page, "student", await annotatedReplay());
    const start = Date.parse(sessions[0]!.startedAt);
    const at = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
    await page.route("**/api/v1/student/works/*/access-log*", (route) => route.fulfill({ json: {
      entries: [opening(1, at(1450), "teacher", "live_view", "Petar"), opening(2, at(-1430), "mentor", "submitted_text", "Jana")],
      next: null, continued: false,
    } }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto(path);
    const panel = page.locator("details", { has: page.locator("summary", { hasText: "Otvaranja rada i sesije pisanja u istoj crti" }) });
    await panel.locator("summary").focus();
    await page.keyboard.press("Enter");
    const rows = panel.getByRole("listitem");
    await expect(rows).toHaveCount(2 + sessions.length);
    await expect(rows.first()).toContainText("Petar Ogledni");
    await expect(rows.first()).toContainText("nastavnik", { ignoreCase: true });
    await expect(rows.first().locator("time")).toHaveText(/\d{2}:\d{2}/);
    await expect(rows.nth(sessions.length)).toContainText("Početak sesije 1");
    await expect(rows.last()).toContainText("Jana Ogledni");
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await axe(page, info, `replay-access-${width}-${theme}`);
      if (process.env.SNIMKE) await panel.screenshot({ path: `${process.env.SNIMKE}/${width}-${theme}.png` });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
