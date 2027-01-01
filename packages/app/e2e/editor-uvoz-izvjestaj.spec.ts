// ED-POB-28: every record of an import that did not become a source is listed with its reason and a way out, also after
// a reload; two sources of the work can be joined. The manuscript, the sources and the records are invented here.
import { createHash } from "node:crypto";
import { FIXTURE_V4 } from "../../editor-core/src/document/document/fixture-v4";
import { REVISION_ZERO_V4_SHA256 } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { SCREENS } from "./a11y/screens";
import { skipGuide } from "./fixtures/guide";
import { expect, test } from "./fixtures/test";
import { generatedServer } from "./viz/server";
import type { Page } from "@playwright/test";

const work = SCREENS.find(({ name }) => name === "student: rad")!;
const sid = (n: number) => `abababab-abab-4bab-8bab-00000000000${n}`;
const article = (n: number, extra: object = {}) => ({
  id: sid(n), type: "article", authors: [{ kind: "person", family: "Primjerić", given: "Ana" }], year: 2019,
  title: "Ogledni članak o kompostu", journal: "Ogledni časopis", ...extra,
});
const SOURCES = [article(1), article(2, { volume: "4", pages: "11–20" }), { ...article(3), title: "Ogledni članak o vrtu", year: 2021 }];
const jcs = canonicalizeJcs({ ...structuredClone(FIXTURE_V4), sources: SOURCES } as unknown as Parameters<typeof canonicalizeJcs>[0]);
const RECORDS = `@article{a, author={Primjerić, Ana}, title={Ogledni članak o vrtu}, journal={Ogledni časopis}, year={2021}, volume={6}, number={2}, pages={3--9}}
@book{b, author={Uzorković, Borna}, title={Ogledna knjiga bez nakladnika}, year={2015}, address={Osijek}}
@book{c, author={Ogledić, Cvita}, title={Ogledni priručnik}, year={2022}, address={Zagreb}, publisher={Ogledna naklada}}
@book{d, title={Ogledni zbornik}, year={2010}`;
const SHOTS = process.env.SNIMKE;
if (SHOTS) test.use({ deviceScaleFactor: 2 });

async function sourcesTab(page: Page) {
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  const tab = page.getByRole("tab", { name: /^Izvori/u });
  if (!(await tab.isVisible())) await page.getByRole("button", { name: "Mentor", exact: true }).first().click();
  await tab.click();
}

for (const [width, height] of [[390, 844], [1440, 900]] as const) {
  test(`records that were not imported wait with their reason, and doubles can be joined at ${width}px`, async ({ page }, info) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    const fake = generatedServer("puno");
    let revision = 0;
    let stored = Buffer.from(jcs);
    let head: Record<string, unknown> = {};
    const points: unknown[] = [];
    let saved: { id: string; volume?: string }[] = [];
    await page.route("**/api/v1/**", (route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      if (request.method() === "GET" && /\/sources\/[^/]+\/notes$/u.test(pathname)) return route.fulfill({ json: { notes: [] } });
      if (request.method() === "GET" && /\/sources\/[^/]+\/proofs$/u.test(pathname)) return route.fulfill({ json: { proofs: [] } });
      if (request.method() === "POST" && pathname.endsWith("/checkpoints")) {
        points.push(request.postDataJSON());
        if (points.length % 2 === 1) return route.fulfill({ status: 422, json: {
          error: "invalid_input", code: "invalid_input", messageKey: "errors.invalidInput", status: 422,
          requestId: "00000000-0000-4000-8000-00000ed7000e",
        } });
        return route.fulfill({ json: { outcome: "saved", revision } });
      }
      const response = fake.answer("student", request.method(), pathname, request.postData());
      if (response === "hang") return;
      if (pathname.startsWith("/api/v1/evidence/commit")) {
        const accepted = JSON.parse(response.body ?? "{}");
        if (accepted.receipt?.status === "signed") {
          revision = accepted.revision;
          const { segmentHash, sequenceTo, acceptedAt } = accepted.receipt.signedReceipt.payload;
          stored = Buffer.from(request.postDataJSON().document, "base64");
          saved = JSON.parse(stored.toString("utf8")).sources;
          head = { currentRevision: revision, headSegmentHash: segmentHash, lastSequenceTo: sequenceTo, lastSignedAt: acceptedAt };
        }
      }
      if (pathname !== "/api/v1/evidence/open") return route.fulfill(response);
      const result = JSON.parse(response.body ?? "{}");
      delete result.schemaVersion;
      return route.fulfill({ json: {
        ...result, ...head, workKind: "text", workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256,
        documentHash: createHash("sha256").update(stored).digest("hex"), document: stored.toString("base64"),
      } });
    });
    const look = async (name: string) => {
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        await axe(page, info, `uvoz-${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    await page.goto(`/aplikacija${work.path}`);
    const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
    await expect(editor).toBeVisible({ timeout: 20_000 });
    await skipGuide(page);
    await editor.click();
    // The middle of the sheet can be a picture; letters are typed at the start of the text instead.
    await page.keyboard.press("Control+Home");
    await page.keyboard.insertText("Uvod. ");
    await expect.poll(() => revision).toBeGreaterThan(0);
    await sourcesTab(page);
    await page.getByRole("button", { name: "Uvezi izvore", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Uvezi izvore" });
    await dialog.getByLabel("Zapisi izvora").fill(RECORDS);
    await dialog.getByRole("button", { name: "Uvezi", exact: true }).press("Enter");
    await expect(dialog.getByText("Izvori nisu dodani. Unos je ostao u prozoru. Pokušajte ponovno.")).toBeVisible();
    await expect(dialog.getByLabel("Zapisi izvora")).toHaveValue(RECORDS);
    const importPoint = { name: "Prije uvoza", expectedRevision: revision };
    expect(points).toEqual([importPoint]);
    await dialog.getByRole("button", { name: "Uvezi", exact: true }).press("Enter");
    await expect.poll(() => revision).toBeGreaterThan(importPoint.expectedRevision);
    expect(points).toEqual([importPoint, importPoint]);
    const held = dialog.locator("[data-held-records]");
    await expect(held.getByRole("listitem")).toHaveCount(3);
    await expect(held.getByRole("listitem").nth(0)).toContainText("Spajanjem se dopunjuje: svezak, broj, stranice.");
    await expect(held.getByRole("listitem").nth(1)).toContainText("nedostaje: nakladnik");
    await expect(held.getByRole("listitem").nth(2)).toContainText("Zapis se ne može pročitati.");
    await expect(dialog.getByText("Uvezeno: 1, preskočeno duplikata: 0. Čeka vašu odluku: 3.")).toBeVisible();
    await held.evaluate((node) => node.scrollIntoView({ block: "start" }));
    await look("izvjestaj");

    await expect.poll(() => revision).toBeGreaterThan(0);
    await page.reload();
    await sourcesTab(page);
    await page.getByRole("button", { name: "Uvezi izvore", exact: true }).click();
    await expect(held.getByRole("listitem")).toHaveCount(3);
    const complete = held.getByRole("button", { name: "Spoji: Ogledni članak o vrtu" });
    await complete.press("Enter");
    await expect(held.getByRole("status")).toHaveText("Izvor se trenutačno ne može promijeniti. Pokušajte ponovno.");
    await expect(held.getByRole("listitem")).toHaveCount(3);
    expect(revision).toBeGreaterThan(0);
    const heldPoint = { name: "Prije spajanja izvora", expectedRevision: revision };
    expect(points).toEqual([importPoint, importPoint, heldPoint]);
    await complete.press("Enter");
    await expect(held.getByRole("listitem")).toHaveCount(2);
    await expect(held.getByRole("heading")).toBeFocused();
    expect(points).toEqual([importPoint, importPoint, heldPoint, heldPoint]);
    await expect.poll(() => revision).toBeGreaterThan(heldPoint.expectedRevision);
    expect(saved.find(source => source.id === sid(3))?.volume).toBe("6");
    await held.getByRole("button", { name: "Dopuni: Ogledna knjiga bez nakladnika" }).press("Enter");
    await expect(held.getByLabel("Mjesto")).toHaveValue("Osijek");
    await held.getByLabel("Nakladnik").fill("Ogledna naklada");
    await held.getByLabel("Nakladnik").scrollIntoViewIfNeeded();
    await look("dopuna");
    const addPoint = { name: "Prije uvoza", expectedRevision: revision };
    await held.getByLabel("Nakladnik").press("Enter");
    await expect(held.getByRole("status")).toHaveText("Izvor se trenutačno ne može promijeniti. Pokušajte ponovno.");
    await expect(held.getByLabel("Nakladnik")).toHaveValue("Ogledna naklada");
    await expect(held.getByRole("listitem")).toHaveCount(2);
    expect(points).toEqual([importPoint, importPoint, heldPoint, heldPoint, addPoint]);
    await held.getByLabel("Nakladnik").press("Enter");
    await expect.poll(() => revision).toBeGreaterThan(addPoint.expectedRevision);
    await expect(held.getByRole("listitem")).toHaveCount(1);
    await expect(held.getByRole("status")).toHaveText("Dodano u izvore: Ogledna knjiga bez nakladnika.");
    await page.keyboard.press("Escape");
    // On a phone the panel closes with the window.
    await expect(dialog).toBeHidden();
    await sourcesTab(page);

    await page.getByRole("button", { name: "Uskladi literaturu", exact: true }).click();
    const sync = page.getByRole("dialog", { name: "Uskladi literaturu" });
    await expect(sync.getByText("Zapisi koji čekaju vašu odluku (1)").first()).toBeVisible();
    await sync.getByText(/^Za dopuniti/u).first().click();
    const join = sync.getByRole("button", { name: "Spoji i zadrži drugi: Ogledni članak o kompostu" });
    await join.evaluate((node) => node.scrollIntoView({ block: "center" }));
    await look("spajanje");
    await join.press("Enter");
    await expect(sync.getByText("Izvor se trenutačno ne može promijeniti. Pokušajte ponovno.")).toBeVisible();
    expect(revision).toBeGreaterThan(0);
    const point = { name: "Prije spajanja izvora", expectedRevision: revision };
    expect(points).toEqual([importPoint, importPoint, heldPoint, heldPoint, addPoint, addPoint, point]);
    await join.press("Enter");
    await expect(sync.getByText("Izvori su spojeni.")).toBeFocused();
    await expect(join).toHaveCount(0);
    expect(points).toEqual([importPoint, importPoint, heldPoint, heldPoint, addPoint, addPoint, point, point]);
    await expect.poll(() => revision).toBeGreaterThan(point.expectedRevision);
    expect(saved.some(source => source.id === sid(1))).toBe(false);
    expect(saved.some(source => source.id === sid(2))).toBe(true);
  });
}
