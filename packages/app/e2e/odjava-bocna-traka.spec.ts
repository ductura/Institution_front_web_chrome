// The side bar of an open tab after its session ended in another tab: nothing of the earlier person stays in it, and
// the next page opened from it belongs to the person signed in now.
// The server is the VIZ "puno" scenario over the contract's vectors; every person and identifier is invented.
import type { BrowserContext } from "@playwright/test";
import { expect, test, type Page } from "./fixtures/test";
import { FIKSNI_DATUM } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

type Person = { displayName: string; sessionTag: string; journalScope: string };
const ANA: Person = { displayName: "Ana Ogledna", sessionTag: "a".repeat(64), journalScope: "1".repeat(64) };
const IVO: Person = { displayName: "Ivo Primjer", sessionTag: "f".repeat(64), journalScope: "9".repeat(64) };

for (const { role, path, next } of [
  { role: "teacher", path: "/aplikacija/nastavnik/radovi-uz-mentora", next: "Kalendar" },
  { role: "student", path: "/aplikacija/student/moji-zadaci", next: "Moj tjedan" },
] as const) {
  // One browser has one cookie: every tab gets the person signed in last.
  const opened = async (context: BrowserContext, now: () => Person): Promise<Page> => {
    const page = await context.newPage();
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const req = route.request();
      const result = server.answer(role, req.method(), new URL(req.url()).pathname);
      if (result === "hang") return undefined;
      if (typeof result.body === "string" && result.body.includes('"sessionTag"')) {
        return route.fulfill({ ...result, body: JSON.stringify({ ...JSON.parse(result.body), ...now() }) });
      }
      return route.fulfill(result);
    });
    await page.goto(path);
    return page;
  };

  test(`the ${role}'s side bar lets go of the earlier person`, async ({ context }) => {
    let person = ANA;
    const first = await opened(context, () => person);
    const rail = first.getByRole("complementary");
    await expect(rail.getByText(ANA.displayName).first()).toBeVisible();
    const bell = rail.getByRole("button", { name: /^Obavijesti/ });
    await expect(bell).toBeVisible();

    person = IVO;
    const other = await opened(context, () => person);
    await expect(other.getByRole("complementary").getByText(IVO.displayName).first()).toBeVisible();

    await expect(first.getByText(ANA.displayName)).toHaveCount(0);
    await expect(first.getByText(IVO.displayName)).toHaveCount(0);
    await expect(bell).toHaveCount(0);
    // "Odjava" here would sign out the other person.
    await expect(first.getByRole("button", { name: /Odjava/, includeHidden: true })).toHaveCount(0);
    await expect(other.getByRole("complementary").getByText(IVO.displayName).first()).toBeVisible();

    await rail.getByRole("link", { name: next }).press("Enter");
    await expect(rail.getByText(IVO.displayName).first()).toBeVisible();
    await expect(first.getByText(ANA.displayName)).toHaveCount(0);
    await expect(bell).toBeVisible();
  });
}
