// IDN-17: a teacher who also studies joins a course as a student and then has two spaces that do not mix.
// Invented data only.
import { expect, test, type Page } from "@playwright/test";

import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { openAccountMenu } from "./rail-izbornik";
import { generatedServer } from "./viz/server";

const SHOTS = "../../docs/snimke/idn-17";
const ENROL = "/aplikacija/student/upis-u-kolegij";

/** The fake server, whose session gains the student role only after an accepted code. */
async function asTeacher(page: Page, post: { status: number; body: unknown }) {
  const server = generatedServer("puno");
  let student = false;
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (pathname === "/api/v1/student/enrollments" && request.method() === "POST") {
      student = post.status === 200;
      return route.fulfill({ status: post.status, contentType: "application/json", body: JSON.stringify(post.body) });
    }
    // No picture, so the profile shows initials; the generated answer is not a drawable image.
    if (pathname === "/api/v1/me/profile-photo") return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ photo: null }) });
    // The person stays the same on both sides, so their name does too.
    const acting = pathname !== "/api/v1/me" && page.url().includes("/student/") ? "student" : "teacher";
    const result = server.answer(acting, request.method(), pathname, request.postData());
    if (result === "hang") return undefined;
    if (pathname === "/api/v1/me" && result.status === 200 && typeof result.body === "string") {
      return route.fulfill({ ...result, body: JSON.stringify({ ...JSON.parse(result.body), roles: student ? ["teacher", "student"] : ["teacher"] }) });
    }
    return route.fulfill(result);
  });
}

/** The loading splash and the entrance animations are over, and nothing is hovered. */
async function settle(page: Page) {
  await page.mouse.move(0, 0);
  await expect(page.getByText("100 %")).toBeHidden();
  await page.waitForTimeout(2000);
}

/** The title and the code field start to the right of the side bar. */
async function besideTheRail(page: Page, state: string) {
  const edge = async () => {
    const bar = (await rail(page).boundingBox())!;
    return bar.x + bar.width;
  };
  for (const part of [page.getByRole("heading", { level: 1 }), page.getByRole("textbox")]) {
    await expect.poll(async () => (await part.boundingBox())!.x - await edge(), { message: state }).toBeGreaterThanOrEqual(0);
  }
}

const rail = (page: Page) => page.getByRole("complementary", { name: "Bočna navigacija" });
/**
 * The links of one space in the side bar and on the page. The bell is one list per person, so its panel is not counted:
 * it stands inside the side bar, and whether its lines are already read at the moment of the check is only timing.
 */
const links = (page: Page, space: "student" | "nastavnik") => rail(page).or(page.locator("main")).locator(`a[href*="/${space}/"]:not([aria-label="Popis obavijesti"] a)`);

const ENROLLED = { status: 200, body: { outcome: "enrolled_no_assignment", courseId: "00000000-0000-4000-8000-0000000000c1" } };
const entryOf = (page: Page) => page.getByRole("link", { name: "Upis u kolegij kao student" });
const joining = (page: Page) => page.getByRole("heading", { level: 1, name: "Upis u kolegij kao student" });

/** The page of one space has arrived: its title and its own links, none of the other space's. */
async function onlyIn(page: Page, space: "student" | "nastavnik", title: string) {
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  await expect(links(page, space)).not.toHaveCount(0);
  await expect(links(page, space === "student" ? "nastavnik" : "student")).toHaveCount(0);
}

test("a teacher enrols from the profile and gets a second, separate space", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await asTeacher(page, ENROLLED);
  await page.goto("/aplikacija/profil");
  await expect(rail(page).getByRole("link", { name: "Upis u kolegij" })).toHaveCount(0);
  await entryOf(page).click();
  await expect(joining(page)).toBeVisible();

  await page.getByRole("textbox").fill("ABCD1234");
  await page.getByRole("button", { name: "Upiši", exact: true }).click();
  await expect(page).toHaveURL(/\/student\/upis-u-kolegij\/00000000-0000-4000-8000-0000000000c1$/);
  await openAccountMenu(page);
  const spaces = page.getByRole("group", { name: "Aktivni prostor" });
  await expect(spaces.getByRole("button", { name: "Student" })).toHaveAttribute("aria-pressed", "true");

  await spaces.getByRole("button", { name: "Nastavnik" }).click();
  await expect(page).toHaveURL(/\/nastavnik\/moji-kolegiji$/);
  await onlyIn(page, "nastavnik", "Moji kolegiji");
  // A direct link to a student page switches the space; one back to a teacher page switches it again.
  await page.goto("/aplikacija/student/moji-zadaci");
  await expect(page).toHaveURL(/\/student\/moji-zadaci$/);
  await onlyIn(page, "student", "Moji zadaci");
  await page.goto("/aplikacija/nastavnik/moji-kolegiji");
  await expect(page).toHaveURL(/\/nastavnik\/moji-kolegiji$/);
  await onlyIn(page, "nastavnik", "Moji kolegiji");
  // The new role does not change the person's key, so what this browser already keeps (pins, the bell's archive) stays theirs.
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("ductura.aktivni-prostor.v1:")));
  expect(keys).toEqual([expect.stringContaining(":teacher.")]);
});

test("the profile leads a teacher to the joining page on a computer and on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await asTeacher(page, ENROLLED);
  await page.goto("/aplikacija/profil");
  await expect(entryOf(page)).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${SHOTS}/poslije-profil-1440.png` });
  // On a phone the profile shows its index first; the entry is in the section about the person.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("link", { name: "Vaš profil" }).click();
  await expect(entryOf(page)).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${SHOTS}/poslije-profil-390.png` });

  await entryOf(page).click();
  await expect(joining(page)).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${SHOTS}/poslije-upis-390.png` });
});

test("the joining page keeps clear of the side bar", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await asTeacher(page, ENROLLED);
  await page.goto(ENROL);
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    await settle(page);
    const toggle = rail(page).getByRole("button", { name: /^(Sažmi|Proširi) traku$/ });
    const title = page.getByRole("heading", { level: 1 });
    await besideTheRail(page, `${width}, the bar as it opens`);
    const x = (await title.boundingBox())!.x;
    await toggle.click();
    await settle(page);
    // At 1440 the page makes room for either state; at 1024 the widened bar lies over every page, so nothing moves.
    if (width === 1440) await besideTheRail(page, `${width}, the bar toggled`);
    else expect((await title.boundingBox())!.x).toBe(x);
    await toggle.click();
    await settle(page);
  }
  await page.screenshot({ path: `${SHOTS}/poslije-upis-1440.png` });
});

test("an account without the student status is told why", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await asTeacher(page, { status: 403, body: { error: "forbidden" } });
  await page.goto(ENROL);
  await page.getByRole("textbox").fill("ABCD1234");
  await page.getByRole("button", { name: "Upiši", exact: true }).click();
  await expect(page.getByText("AAI@EduHr za ovaj račun ne navodi studentski status")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/poslije-bez-statusa-390.png` });
});
