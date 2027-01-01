// R-139: a join of pasted lines changes the text only after the point before it is kept. Without a connection nothing
// changes, the offer stays and the sheet stays open; with it back the same button joins. Invented texts and server.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { settle } from "./a11y/check";
import { signedCommits } from "./fixtures/signed-commits";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";

const PDF = [
  "Kišni vrt zadržava vodu s krova i polako je vraća u tlo kroz slo-",
  "jeve pijeska i šljunka. Biljke pritom podnose i sušu i kratko ",
  "stajanje vode, pa ih se sadi u nizu.",
  "Drugi odlomak govori o održavanju, koje je potrebno dvaput na go-",
  "dinu, u proljeće i u jesen.",
].join("\r\n");
const STOPPED = "Ispravak nije primijenjen. Provjerite je li trenutna verzija rada spremljena na poslužitelju i pokušajte ponovno.";

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`R-139: without a connection the join waits and says why, with it the point is kept first (${width})`, async ({ page, context }) => {
    test.setTimeout(90_000);
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.setViewportSize({ width, height });
    const server = generatedServer("puno");
    await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const response = server.answer("student", request.method(), new URL(request.url()).pathname);
      return response === "hang" ? undefined : route.fulfill(response);
    });
    const opened = server.answer("student", "POST", "/api/v1/evidence/open");
    if (opened === "hang" || !opened.body) throw new Error("Missing work in puno");
    const work = JSON.parse(opened.body) as { documentId: string; currentRevision: number };
    let revision = work.currentRevision;
    const points: number[] = [];
    await signedCommits(page, work, (saved) => { revision = saved; });
    await page.route("**/api/v1/works/*/checkpoints", (route) => {
      points.push(revision);
      return route.fulfill({ json: { outcome: "saved", revision } });
    });

    await page.goto(`/aplikacija/student/radni-prostor/${T1}`);
    const sheet = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await sheet.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("Enter");
    await page.evaluate((value) => navigator.clipboard.writeText(value), PDF);
    await page.keyboard.press("Control+V");
    const offer = page.locator("[data-paste-lines]");
    const join = offer.getByRole("button", { name: "Spoji retke" });
    await expect(join).toBeVisible();

    await context.setOffline(true);
    await join.click();
    await expect(offer.getByRole("alert")).toHaveText(STOPPED);
    await expect(sheet).toContainText("stajanje vode");
    await expect(sheet).not.toContainText("kroz slojeve");
    await expect(sheet).toHaveAttribute("contenteditable", "true");
    expect(points).toHaveLength(0);
    await shot(page, `bez-veze-${width}`);

    await context.setOffline(false);
    await expect.poll(() => revision).toBeGreaterThan(work.currentRevision);
    await join.click();
    await expect(sheet).toContainText("kroz slojeve");
    expect(points).toHaveLength(1);
  });
}

// SNIMKE=1 writes the pictures of docs/snimke; a plain run only checks.
async function shot(page: import("./fixtures/test").Page, name: string) {
  if (!process.env.SNIMKE) return;
  const dir = path.resolve(process.cwd(), "../../docs/snimke/R-139-zahvati");
  mkdirSync(dir, { recursive: true });
  await settle(page);
  await page.screenshot({ path: path.join(dir, `${name}.png`) });
}
