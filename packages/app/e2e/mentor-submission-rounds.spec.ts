import { expect, test } from "@playwright/test";
import { teacherLiveHeaders } from "./fixtures/submitted-work";
import { PREDANI_RAD, ZIVI_ETAG, ZIVI_TEKST } from "../test-fakes/viz-nastavnik";
import { FIKSNI_DATUM, T1 } from "../test-fakes/viz-scenariji";
import { generatedServer } from "./viz/server";

const student = "00000000-0000-4000-8000-0000000000e1";
const earlier = "Ranija predaja o vrtovima.";
const at = "2026-12-10T12:00:00.000Z";
const id = (n: number) => "00000000-0000-4000-8000-0000000000a" + n;
function submission(attempt: number, revision: number) {
  return { kind: "submission", id: id(attempt), attempt, submissionId: id(attempt), revision, at, afterDeadline: false, receipt: null };
}

test("mentor opens an earlier round on a phone without switching the submitted work", async ({ page }) => {
  const server = generatedServer("puno", { potvrdeniRad: true });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  const reads: string[] = [];
  await page.route("**/api/v1/**", route => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === `/api/v1/works/${PREDANI_RAD}/versions`) return route.fulfill({ json: {
      versions: [{ kind: "submission", revision: 7, savedMinute: at, afterDeadline: false }], nextBeforeRevision: null,
    } });
    if (path === `/api/v1/teacher/assignments/${T1}/students/${student}/submission-history`) return route.fulfill({ json: {
      events: [submission(1, 2), { kind: "withdrawal", id: id(5), attempt: 1, submissionId: id(1), revision: 2, at, receipt: null },
        submission(2, 4), submission(3, 4), submission(4, 7)],
    } });
    if (path.includes("/submission-versions/")) {
      reads.push(path);
      return route.fulfill({ json: { revision: 4, round: 3, current: false,
        document: JSON.stringify(ZIVI_TEKST).replace(ZIVI_TEKST.nodes[0]!.children[0]!.text, earlier) } });
    }
    const result = server.answer("teacher", req.method(), path, req.postData());
    if (result === "hang") return;
    if (path === `/api/v1/teacher/works/${PREDANI_RAD}/live`) return route.fulfill({
      ...result, headers: teacherLiveHeaders(ZIVI_ETAG, 7, 4),
    });
    return route.fulfill(result);
  });
  await page.goto(`/aplikacija/nastavnik/rad/${PREDANI_RAD}`);
  const current = page.getByRole("button", { name: /^Verzija 7/ });
  await current.click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Sve predaje" }).click();
  await expect(dialog.getByRole("button", { name: /^Predaja 2/ })).toBeDisabled();
  await expect(dialog.getByText("Predaja 1")).toHaveCount(0);
  expect(reads).toEqual([]);
  const open = dialog.getByRole("button", { name: /^Predaja 3/ });
  expect((await open.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await open.click();
  await expect(dialog.getByText(earlier)).toBeVisible();
  expect(reads).toEqual([`/api/v1/teacher/works/${PREDANI_RAD}/submission-versions/4`]);
  for (const [width, height] of [[320, 568], [844, 390], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await expect(dialog.getByText(earlier)).toBeVisible();
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await dialog.locator(":scope > div").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await dialog.getByRole("button", { name: "Zatvori" }).click();
  await expect(current).toBeVisible();
  await expect(page.getByText(earlier)).toHaveCount(0);
  await expect(page.getByText(ZIVI_TEKST.nodes[0]!.children[0]!.text, { exact: true }).first()).toBeVisible();
});
