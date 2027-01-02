// OC-50: from a criterion to the paragraphs it is judged by and on to how each came about, by keyboard, at 1440 and 360 px, in
// both themes, and still there after a reload. Every text and name is invented.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import type { TestInfo } from "@playwright/test";

import type ContractVectors from "../../../src/client/migration-contract-vectors.generated.json";
import { REVISION_ZERO_JCS } from "../../editor-core/src/document/document/revision-zero";
import { canonicalizeJcs } from "../../editor-core/src/document/forensics/jcs";
import { axe, setTheme } from "./a11y/check";
import { teacherSharedHeaders } from "./fixtures/submitted-work";
import { openWorkFolds } from "./fixtures/folds";
import { expect, test, type Page } from "./fixtures/test";

const SHOTS = process.env.CRITERION_SHOTS;
const vectors = JSON.parse(readFileSync(new URL("../../../src/client/migration-contract-vectors.generated.json", import.meta.url), "utf8")) as typeof ContractVectors;
const vector = (route: string, name: string) => vectors.find((v) => v.route === route && v.name === name)!.response.body;
const WORK = "ogledni-rad-0050";
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000a1";
const TEXTS = ["Ogledni uvod o gradskim vrtovima.", "Ogledna rasprava o navodnjavanju.", "Ogledni zaključak.",
  // Longer than the label, which is cut after its last whole word: never "…zalijevanja.…".
  `Ogledni ${"dugi ".repeat(16)}opis zalijevanja. ${"Nastavak ".repeat(8)}`.trim()];
const manuscript = JSON.parse(REVISION_ZERO_JCS) as { nodes: { id: string; children: object[] }[] };
const ids = TEXTS.map((_, i) => `00000000-0000-4000-8000-00000000050${i + 1}`);
manuscript.nodes = TEXTS.map((text, i) => ({ ...manuscript.nodes[0]!, id: ids[i]!, children: [{ type: "text", marks: [], text }] }));
const snapshot = canonicalizeJcs(manuscript as never);
const etag = `"${createHash("sha256").update(snapshot).digest("hex")}"`;
const LEVELS = ["Slabo", "Dobro", "Izvrsno"].map((label) => ({ label, descriptor: "Ogledni opis." }));

// Linked paragraphs that have left the work, as many as a criterion takes.
const gone = Array.from({ length: 20 }, (_, i) => `00000000-0000-4000-8000-0000000006${10 + i}`);

// Four tests a width, not one: each opens the work anew, and together they came to the 30 s limit on a slow runner.
for (const width of [1440, 360]) {
  const prepare = async (page: Page, info: TestInfo, linked: string[] = []) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    let passages = linked;
    let down = false;
    let aidVersion = 3;
    let replaceAtWrite = false;
    const aid = () => ({ criterionId: "tema", passages, examples: [] });
    const puts: string[][] = [];
    const json = (path: string, body: object) => page.route(`**/api/v1/${path}`, (route) => route.fulfill({ json: body }));
    await json("me", { ...vector("profile.me.get", "teacher-without-name"), roles: ["teacher"] });
    await json("profile/interface-locale", { locale: null });
    await json("teacher/access", { access: "allowed", scope: "a".repeat(64) });
    await json("comments/list", { comments: [] });
    await json(`teacher/works/${WORK}`, { ...vector("teacher.work.get", "middle-work"), documentId: WORK, assignmentId: ASSIGNMENT, state: "nije_predano", studentName: "Iva Ogledna", prevDocumentId: null, nextDocumentId: null });
    await page.route(`**/api/v1/teacher/works/${WORK}/live`, (route) => route.fulfill({ contentType: "application/json", body: snapshot, headers: teacherSharedHeaders(etag, 1) }));
    await json(`teacher/assignments/${ASSIGNMENT}/rubric`, { version: 3, criteria: [{ id: "tema", title: "Tema rada", levels: LEVELS }] });
    await json(`teacher/works/${WORK}/rubric`, { rubricVersion: 3, marks: [{ criterionId: "tema", level: null, note: null }] });
    await page.route(`**/api/v1/teacher/works/${WORK}/rubric-aids`, (route) => (down
      ? route.fulfill({ status: 503, json: { error: "unavailable" } }) : route.fulfill({ json: { rubricVersion: aidVersion, criteria: [aid()] } })));
    await page.route(`**/api/v1/teacher/works/${WORK}/rubric/tema/passages/submission/version`, (route) => {
      const body = route.request().postDataJSON();
      expect(body.expectedSubmissionId).toBeNull();
      expect(body.expectedRubricVersion).toBe(3);
      if (replaceAtWrite) aidVersion = 4;
      if (body.expectedRubricVersion !== aidVersion) return route.fulfill({ status: 409, json: { error: "conflict" } });
      passages = body.passages;
      puts.push(passages);
      return route.fulfill({ json: aid() });
    });
    const check = async (name: string) => {
      for (const theme of ["dark", "light"] as const) {
        await setTheme(page, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await axe(page, info, `${name}-${width}-${theme}`);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}.png` });
      }
    };
    const open = async () => {
      await page.goto(`/aplikacija/nastavnik/rad/${WORK}`);
      // On a phone the tools are behind the bottom bar.
      if (width === 360) await page.getByRole("navigation", { name: "Dijelovi radnog prostora" }).getByRole("button", { name: "Provjera" }).click();
      await openWorkFolds(page);
    };
    const dialog = page.getByRole("dialog", { name: "Odlomci uz kriterij Tema rada" });
    const list = page.getByRole("list", { name: "Odlomci uz kriterij Tema rada" });
    return {
      check, open, dialog, list, puts,
      setDown: (value: boolean) => { down = value; },
      setAidVersion: (value: number) => { aidVersion = value; },
      setReplaceAtWrite: (value: boolean) => { replaceAtWrite = value; },
    };
  };

  // M30: the mark saves itself on leaving the criterion, and a slow save must not swallow the next choice.
  test(`a level chosen by its label is not lost to the save on leaving, ${width} px`, async ({ page }, info) => {
    const { open } = await prepare(page, info);
    const levels: (number | null)[] = [];
    await page.route(`**/api/v1/teacher/works/${WORK}/rubric/tema**`, async (route) => {
      if (route.request().method() !== "PUT" || route.request().url().includes("passages")) return route.fallback();
      const body = route.request().postDataJSON() as { level: number | null; note: string | null };
      levels.push(body.level);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await route.fulfill({ json: { criterionId: "tema", level: body.level, note: body.note } });
    });
    await open();
    const press = async (name: RegExp) => {
      const label = page.locator("label", { hasText: name });
      await label.scrollIntoViewIfNeeded();
      const box = (await label.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(80); // a human press is this long; the save must not start within it
      await page.mouse.up();
    };
    await press(/^Slabo/);
    await press(/^Dobro/);
    await expect(page.getByRole("radio", { name: /^Dobro/ })).toBeChecked();
    expect(levels).toEqual([]);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await expect.poll(() => levels).toEqual([1]);
  });

  test(`a level chosen on the radio itself is saved on leaving the criterion, ${width} px`, async ({ page }, info) => {
    const { open } = await prepare(page, info);
    const saved: string[] = [];
    const ids = ["tema", "struktura"];
    await page.route(`**/api/v1/teacher/assignments/${ASSIGNMENT}/rubric`, (route) => route.fulfill({
      json: { version: 3, criteria: [{ id: "tema", title: "Tema rada", levels: LEVELS }, { id: "struktura", title: "Struktura", levels: LEVELS }] },
    }));
    await page.route(`**/api/v1/teacher/works/${WORK}/rubric`, (route) => route.fulfill({
      json: { rubricVersion: 3, marks: ids.map((criterionId) => ({ criterionId, level: null, note: null })) },
    }));
    await page.route(`**/api/v1/teacher/works/${WORK}/rubric/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      if (route.request().method() !== "PUT" || pathname.includes("passages")) return route.fallback();
      const criterionId = pathname.split("/rubric/")[1]!.split("/")[0]!;
      const body = route.request().postDataJSON() as { level: number | null; note: string | null };
      saved.push(criterionId);
      return route.fulfill({ json: { criterionId, level: body.level, note: body.note } });
    });
    await open();
    const radio = (criterion: string) => page.getByRole("group", { name: criterion, exact: true }).getByRole("radio", { name: /^Dobro/ });
    await radio("Tema rada").click();
    await radio("Struktura").click();
    await expect.poll(() => saved).toEqual(["tema"]);
    await page.getByRole("heading", { name: "Kriteriji ocjenjivanja" }).click();
    await expect.poll(() => saved).toEqual(["tema", "struktura"]);
  });

  test(`the teacher links paragraphs to a criterion, ${width} px`, async ({ page }, info) => {
    const { check, open, dialog, list, puts } = await prepare(page, info);
    await open();
    await page.getByRole("button", { name: "Dodaj odlomke uz kriterij Tema rada" }).press("Enter");
    await dialog.getByRole("checkbox", { name: `3. ${TEXTS[2]}` }).press("Space");
    await dialog.getByLabel("Pronađi odlomak").fill("UVOD");
    await expect(dialog.getByRole("checkbox")).toHaveCount(1);
    await dialog.getByRole("checkbox").press("Space");
    await dialog.getByLabel("Pronađi odlomak").fill("zalijevanja");
    await expect(dialog.getByRole("checkbox")).toHaveAccessibleName(/^4\. Ogledni (dugi )+.*[^\s.]…$/u);
    await expect(dialog.getByRole("status")).toHaveText("Odabrano odlomaka: 2, najviše 20.");
    await dialog.getByLabel("Pronađi odlomak").fill("");
    await check("oc50-izbor");
    await dialog.getByRole("button", { name: "Spremi" }).press("Enter");
    await expect(dialog).toHaveCount(0);
    expect(puts).toEqual([[ids[2], ids[0]]]);
    await open();
    // In the order of the work, not of the choosing.
    await expect(list.getByRole("listitem")).toHaveText([new RegExp(TEXTS[0]!), new RegExp(TEXTS[2]!)]);
    await list.scrollIntoViewIfNeeded();
    await check("oc50-popis");
    await expect(list.getByRole("link", { name: "Nastanak odlomka 3" })).toHaveAttribute("href", `/aplikacija/nastavnik/rad/${WORK}/reprodukcija?odlomak=${ids[2]}`);
  });

  // Found by no search, still listed, and with a full list still taken off.
  test(`a linked paragraph that has left the work can be taken off, ${width} px`, async ({ page }, info) => {
    const { check, open, dialog, puts } = await prepare(page, info, gone);
    await open();
    await page.getByRole("button", { name: "Uredi odlomke uz kriterij Tema rada" }).press("Enter");
    await dialog.getByLabel("Pronađi odlomak").fill("nema ga");
    await expect(dialog.getByRole("checkbox")).toHaveCount(20);
    await dialog.getByRole("checkbox", { name: "Odlomak kojeg više nema u prikazanom radu (1 od 20)", exact: true }).press("Space");
    await dialog.getByLabel("Pronađi odlomak").fill("");
    await dialog.getByRole("checkbox", { name: `2. ${TEXTS[1]}` }).press("Space");
    await check("oc50-nestali");
    await dialog.getByRole("button", { name: "Spremi" }).press("Enter");
    await expect(dialog).toHaveCount(0);
    expect(puts).toEqual([[...gone.slice(1), ids[1]]]);
  });

  test(`a failed read of the paragraphs says so and can be tried again, ${width} px`, async ({ page }, info) => {
    const { open, list, setDown } = await prepare(page, info, gone);
    setDown(true);
    await open();
    const failed = page.getByRole("status").filter({ hasText: "Odlomci uz kriterije trenutačno nisu dostupni." });
    await expect(failed).toBeVisible();
    setDown(false);
    await failed.getByRole("button", { name: "Pokušaj ponovno" }).press("Enter");
    await expect(list.getByRole("listitem")).toHaveCount(20);
  });

  test(`a changed rubric version stops the write and keeps the selection, ${width} px`, async ({ page }, info) => {
    const { open, dialog, puts, setAidVersion, setReplaceAtWrite } = await prepare(page, info, [...gone.slice(1), ids[1]!]);
    await open();
    // Change the version after the last GET. Keep the selection visible and do not resubmit.
    await page.getByRole("button", { name: "Uredi odlomke uz kriterij Tema rada" }).press("Enter");
    await dialog.getByRole("checkbox", { name: `2. ${TEXTS[1]}` }).press("Space");
    setReplaceAtWrite(true);
    await dialog.getByRole("button", { name: "Spremi" }).press("Enter");
    await expect(dialog).toContainText("Predaja ili verzija rubrike promijenila se.");
    await expect(dialog.getByRole("button", { name: "Spremi" })).toBeDisabled();
    await expect(dialog.getByRole("checkbox", { name: `2. ${TEXTS[1]}` })).not.toBeChecked();
    expect(puts).toHaveLength(0);
    await dialog.getByRole("button", { name: "Odustani" }).click();
    setReplaceAtWrite(false);
    setAidVersion(3);

    // A replacement rubric reuses both the criterion id and the linked paragraphs.
    await page.getByRole("button", { name: "Uredi odlomke uz kriterij Tema rada" }).press("Enter");
    await dialog.getByRole("checkbox", { name: `2. ${TEXTS[1]}` }).press("Space");
    setAidVersion(4);
    await dialog.getByRole("button", { name: "Spremi" }).press("Enter");
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: "Verzije kriterija se razlikuju." })).toBeVisible();
    await expect(page.locator("[data-criterion-passages]")).toHaveCount(0);
    expect(puts).toHaveLength(0);
  });
}
