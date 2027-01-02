// "Kako je rad nastao" on the page of the replay (R-7, R-44, R-116): the sessions, the chapters each worked on, what is known about
// a chapter and its replay. The record and every text in it are invented.
import type { Page } from "@playwright/test";

import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { axe, setTheme } from "./a11y/check";
import { filler } from "./fixtures/long-work";
import { serveReplay, type ReplayRole } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.setTimeout(60_000);

type State = Parameters<V4Edit>[0];
const id = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
const place = (state: State, n: number) => {
  let at = -1;
  state.doc.descendants((node, pos) => { if (node.attrs.nodeId === id(n)) at = pos; return at < 0; });
  return { at, node: state.doc.nodeAt(at)! };
};
const block = (type: string, n: number, text: string, before?: number, level = 1): V4Edit => (state) =>
  state.tr.insert(before === undefined ? state.doc.content.size : place(state, before).at,
    v4Schema.nodes[type]!.create({ nodeId: id(n), ...(type === "heading" && { level }) }, v4Schema.text(text)));
const more = (n: number, words: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.insertText(" " + filler(words, n + words), at + node.nodeSize - 1); };
const cut = (n: number, part: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.delete(at + 1 + Math.floor(node.content.size * (1 - part)), at + node.nodeSize - 1); };
const swap = (n: number, words: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.insertText(filler(words, n + 40), at + node.nodeSize - 1 - Math.min(60, node.content.size), at + node.nodeSize - 1); };
const revise = (n: number, from: string, to: string): V4Edit => (state) => {
  const { at, node } = place(state, n);
  const offset = from ? node.textContent.indexOf(from) : node.content.size;
  if (offset < 0) throw new Error("Missing phrase in the synthetic chapter");
  return state.tr.insertText(to, at + 1 + offset, at + 1 + offset + from.length);
};
const drop = (n: number): V4Edit => (state) => { const { at, node } = place(state, n); return state.tr.delete(at, at + node.nodeSize); };
const paste = (edit: V4Edit) => ({ source: "paste" as const, edit });

/** Six chapters: the theory was written first, the introduction later, and the conclusion before the results. */
async function chapterWork() {
  const [UVOD, TEORIJA, METODA, REZULTATI, KRAJ] = [10, 20, 30, 40, 50] as const;
  const startsAt = [2, 4, 6, 8, 10, 11, 12, 14, 16, 18, 19].map((day) => new Date(Date.UTC(2026, 11, day, 9)).toISOString());
  const built = await buildRecordV4([
    [block("heading", TEORIJA, "Teorijski okvir"), paste(block("paragraph", 21, "Gradski vrtovi okupljaju susjede različitih generacija.")),
      revise(21, "različitih generacija", "iz okolnih zgrada"), revise(21, "", " Sudionici zajedno biraju što će saditi i kako će rasporediti posao."),
      block("paragraph", 22, "Raspored rada ovisi o vremenu koje članovi mogu izdvojiti."), revise(22, "članovi", "vrtlari")],
    [paste(revise(22, "", " Na početku sezone svatko preuzima jednu gredicu.")), revise(22, "", " Alat dijele svi članovi."), block("heading", METODA, "Metodologija"), block("paragraph", 31, filler(50, 31)), cut(31, 0.2), more(31, 30)],
    [block("heading", UVOD, "Uvod", TEORIJA), block("paragraph", 11, filler(50, 11), TEORIJA), more(11, 20), cut(11, 0.5), more(11, 25), block("paragraph", 12, filler(30, 12), TEORIJA),
      block("heading", KRAJ, "Zaključak"), block("paragraph", 51, filler(35, 51)), more(51, 10)],
    [revise(21, "", " Na tjednom sastanku dogovaraju raspored zalijevanja i razmjenjuju sjeme."), revise(21, " iz okolnih zgrada", ""),
      revise(22, "svatko preuzima jednu gredicu", "članovi biraju gredice u parovima"), revise(22, "", " Kad jedan vrtlar ode na put, drugi preuzima brigu o sadnicama.")],
    [more(31, 40), more(31, 15), block("heading", REZULTATI, "Rezultati", KRAJ), block("paragraph", 41, filler(80, 41), KRAJ), paste(block("paragraph", 42, filler(60, 42), KRAJ)), cut(42, 0.3)],
    [swap(21, 12), cut(22, 0.2), more(41, 20), swap(41, 14), paste(more(42, 20)), more(42, 45)],
    [swap(11, 16), drop(12), more(11, 30), more(41, 40), swap(42, 30), more(42, 30)],
    [more(11, 18), more(51, 40), swap(51, 14), more(51, 40)],
    [block("heading", 60, "Rasprava", KRAJ), block("paragraph", 61, filler(85, 61), KRAJ), more(41, 12), paste(more(61, 43)), cut(61, 0.1)],
    [more(31, 28), more(61, 24), swap(41, 20)],
    [swap(61, 18), cut(42, 0.2), more(61, 10)],
  ], { startsAt });
  return { workId: V4_DOCUMENT_ID, total: 73, record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } };
}

async function open(page: Page, role: ReplayRole, width = 1440, submitted: readonly number[] = [7, 11]) {
  const { path } = await serveReplay(page, role, await chapterWork(), "valid", submitted);
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  const close = page.getByRole("dialog", { name: "Reprodukcija cijelog rada" }).getByRole("button", { name: /^(Natrag|Zatvori)/ }).first();
  if (await close.isVisible().catch(() => false)) await close.click();
  return page.locator("[data-made]");
}

for (const role of ["student", "teacher"] as const) {
  test(`${role}: the chart and scope menu replay the same introduction including its deleted paragraph`, async ({ page }) => {
    const built = await buildRecordV4([[
      block("heading", 10, "Uvod"), block("paragraph", 11, "Prvi nacrt."),
      revise(11, "Prvi", "Drugi"), revise(11, "Drugi", "Treći"), drop(11), block("heading", 20, "Zaključak"),
    ]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 9,
      record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(path);
    const made = page.locator("[data-made]");
    await made.getByRole("button", { name: "Uvod", exact: true }).click();
    await made.getByRole("button", { name: "Reproduciraj poglavlje" }).click();
    const replay = page.locator("[data-rp-window]");
    const scope = replay.locator("[data-rp-scope]");
    const track = replay.getByLabel("Položaj u zapisu");
    const draft = replay.getByRole("document").locator(`[data-node-id="${id(11)}"]`);
    const steps = async () => {
      await expect(scope).toHaveText("Uvod");
      await track.press("End");
      const last = await track.getAttribute("aria-valuetext");
      await track.press("ArrowLeft");
      await expect(draft).toContainText("Treći");
      const before = await track.getAttribute("aria-valuetext");
      await track.press("ArrowLeft");
      await expect(draft).toContainText("Drugi");
      return [last, before, await track.getAttribute("aria-valuetext")];
    };
    const chart = await steps();
    const count = await track.getAttribute("max");
    // R-7: back to the whole work, the reader stays on the change they were reading.
    const here = await replay.locator(".broj b").first().textContent();
    await scope.click();
    await replay.getByRole("dialog", { name: "Što se reproducira", exact: true }).getByRole("button", { name: "Cijeli rad", exact: true }).click();
    await expect(replay.locator(".broj b").first()).toHaveText(here!);
    await expect(draft).toContainText("Drugi");

    for (const name of ["Cijeli rad", "Uvod"]) {
      await scope.click();
      await replay.getByRole("dialog", { name: "Što se reproducira", exact: true }).getByRole("button", { name, exact: true }).click();
      await expect(scope).toHaveText(name);
    }
    await expect(track).toHaveAttribute("max", count!);
    expect(await steps()).toEqual(chart);
  });

  test(`${role}: the subheading retains the draft deleted beneath it`, async ({ page }) => {
    const built = await buildRecordV4([[
      block("heading", 10, "Uvod"), block("heading", 11, "Cilj", undefined, 2),
      block("paragraph", 12, "Prvi nacrt."), revise(12, "Prvi", "Drugi"), drop(12), block("heading", 20, "Zaključak"),
    ]]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 9,
      record: { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} } });
    await page.goto(path);
    const made = page.locator("[data-made]");
    await made.getByRole("button", { name: "Uvod", exact: true }).click();
    await made.getByRole("button", { name: "Reproduciraj poglavlje" }).click();
    const replay = page.locator("[data-rp-window]");
    const scope = replay.locator("[data-rp-scope]");
    await scope.click();
    await replay.getByRole("dialog", { name: "Što se reproducira", exact: true }).getByRole("button", { name: "Cilj", exact: true }).click();
    await expect(scope).toHaveText("Cilj");
    const track = replay.getByLabel("Položaj u zapisu");
    const draft = replay.getByRole("document").locator(`[data-node-id="${id(12)}"]`);
    await track.press("End");
    await expect(draft).toHaveCount(0);
    await track.press("ArrowLeft");
    await expect(draft).toContainText("Drugi nacrt.");
    await track.press("ArrowLeft");
    await expect(draft).toContainText("Prvi nacrt.");
  });

  test(`${role}: the chapters stand in the order of the work, under the sessions that worked on them`, async ({ page }) => {
    const made = await open(page, role);
    await setTheme(page, "dark");
    await expect(page.locator("[data-shell]")).toHaveCSS("background-color", "rgb(25, 26, 26)");
    // The chart stands on the page itself: no card around it.
    await expect(made).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(made).toHaveCSS("border-top-width", "0px");
    await expect(made.getByRole("rowheader")).toHaveText(["Uvod", "Teorijski okvir", "Metodologija", "Rezultati", "Rasprava", "Zaključak"]);
    await expect(made.locator("header li")).toContainText(["11 dana", "11 sesija", "73 promjene"]);
    // The words are the same for both roles.
    await made.getByRole("button", { name: "Uvod", exact: true }).click();
    await expect(made).toContainText("3 sesije, 10 promjena, ostalo");
    await made.getByRole("button", { name: "Zaključak", exact: true }).click();
    await expect(made).toContainText("2 sesije, 6 promjena, ostalo");
    await expect(made).toContainText("Započeto prije dijela „Rasprava”, koji u radu stoji ispred njega. Nastajalo u sesijama 3 i 8.");
    await expect(made.getByRole("gridcell", { name: /^Uvod, Sesija 3: 6 promjena, Upisano \d+/ })).toHaveCount(1);
  });
}

test("a chapter is replayed alone, its text is opened at the heading, and a cell opens its first change", async ({ page }) => {
  const made = await open(page, "teacher");
  const replay = page.locator("[data-rp-window]");
  const back = () => replay.getByRole("button", { name: /^(Natrag|Zatvori)/ }).first().click();
  await made.getByRole("button", { name: "Metodologija", exact: true }).click();
  await made.getByRole("button", { name: "Reproduciraj poglavlje" }).click();
  await expect(replay).toBeVisible();
  await expect(replay.getByRole("button", { name: /Metodologija/ }).first()).toBeVisible();
  await back();

  await made.getByRole("button", { name: "Rezultati", exact: true }).click();
  await made.getByRole("button", { name: "Otvori u tekstu" }).click();
  await expect(replay.locator("article").getByText("Rezultati", { exact: true })).toBeInViewport();
  await back();

  const cell = made.getByRole("button", { name: /^Zaključak, Sesija 3:/ });
  await cell.click();
  // The track replays its own chapter: the scope is named, and it opens at the first change of the cell.
  await expect(replay.locator("[data-rp-scope]")).toHaveText("Zaključak");
  await expect(replay.getByRole("status").first()).toContainText("Promjena 28 od 73, izvor ove promjene: upisano Vrsta dokaza: opaženo. Promjena 28: umetnuto 9 znakova");
  // Back to the whole work from the list: the same change stays on the sheet.
  await replay.locator("[data-rp-scope]").click();
  await replay.getByRole("dialog", { name: "Što se reproducira", exact: true }).getByRole("button", { name: "Cijeli rad", exact: true }).click();
  await expect(replay.locator("[data-rp-scope]")).toHaveText("Cijeli rad");
  await expect(replay.getByRole("status").first()).toContainText("Promjena 28 od 73");
  await page.keyboard.press("Escape");
  await expect(replay).toBeHidden();
  await expect(cell).toBeFocused();
});

test("the keyboard walks from cell to cell and through the sessions, on a phone without a fault in both themes", async ({ page }, info) => {
  const made = await open(page, "student", 360);
  // A phone opens the chart by weeks; this walk is about sessions.
  await made.getByText("Sesije", { exact: true }).click();
  const first = made.getByRole("button", { name: /^Uvod, Sesija 3:/ });
  await made.getByRole("button", { name: "Uvod", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(made.getByRole("button", { name: /^Uvod, Sesija 7:/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(made.getByRole("button", { name: /^Rezultati, Sesija 7:/ })).toBeFocused();
  await made.locator("button[aria-pressed]").nth(3).click();
  const panel = page.locator("[data-session-panel]");
  await expect(panel.getByRole("heading", { name: "Sesija 4" })).toBeVisible();
  await panel.getByRole("button", { name: "Sljedeća sesija" }).click();
  await expect(panel.getByRole("heading", { name: "Sesija 5" })).toBeVisible();
  await made.getByRole("button", { name: "Zaključak", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const theme of ["dark", "light"] as const) {
    await setTheme(page, theme);
    await axe(page, info, `replay chapters 360 ${theme}`);
  }
});

test("calendar weeks keep the selected session and the expanded chapter", async ({ page }) => {
  const made = await open(page, "teacher");
  const sessions = made.locator("button[aria-pressed]");
  await expect(sessions).toHaveCount(11);
  await sessions.nth(3).click();
  const panel = page.locator("[data-session-panel]");
  await expect(panel.getByRole("heading", { name: "Sesija 4" })).toBeVisible();
  const theory = made.getByRole("button", { name: "Teorijski okvir", exact: true });
  await theory.click();
  const bySession = made.getByRole("radio", { name: "Sesije" });
  await bySession.press("ArrowRight");
  await expect(made.getByRole("radio", { name: "Tjedni" })).toBeChecked();
  await expect(made.locator('[data-unit="week"] > button')).toHaveCount(3);
  await expect(made.getByRole("button", { name: /^Teorijski okvir, 7.–13. 12.:/ })).toBeVisible();
  await expect(theory).toHaveAttribute("aria-expanded", "true");
  await expect(panel.getByRole("heading", { name: "Sesija 4" })).toBeVisible();
  await made.getByRole("radio", { name: "Tjedni" }).press("ArrowLeft");
  await expect(bySession).toBeChecked();
  await expect(sessions.nth(3)).toHaveAttribute("aria-pressed", "true");
  await expect(theory).toHaveAttribute("aria-expanded", "true");
});

test("the menu and one way back stay beside the selected session", async ({ page }) => {
  const made = await open(page, "teacher");
  await made.locator("button[aria-pressed]").nth(3).click();
  await expect(page.locator("[data-shell] > aside").first()).toBeVisible();
  const back = page.locator("a:has(+ h1)");
  await expect(back).toHaveCount(1);
  await expect(back).toBeVisible();
  await expect(page.getByRole("button", { name: /izbornik/ })).toHaveCount(0);
  await expect(page.locator("#rp-session")).toHaveText("Sesija 4");
});

test("the student saves a note on the chosen session and sees it after reloading on a phone", async ({ page }) => {
  // R-4: only a work with no standing submission takes a note.
  const made = await open(page, "student", 360, []);
  const panel = page.locator("[data-session-panel]");
  const note = "Razrađujem primjer za raspravu.";
  async function fourth() {
    await made.getByText("Sesije", { exact: true }).click();
    await made.locator("button[aria-pressed]").nth(3).click();
    await panel.getByRole("tab", { name: "Bilješka" }).click();
  }
  await fourth();
  await panel.getByRole("button", { name: "Dodaj bilješku, sesija 4" }).click();
  const dialog = page.getByRole("dialog", { name: "Bilješka uz sesiju 4" });
  await dialog.getByLabel("Što ste radili?").fill(note);
  await dialog.getByRole("button", { name: "Spremi" }).click();
  await expect(panel.getByRole("button", { name: "Uredi bilješku, sesija 4" })).toBeFocused();
  await page.reload();
  await fourth();
  await expect(panel).toContainText(note);
  await panel.getByRole("button", { name: "Sljedeća sesija" }).click();
  await panel.getByRole("tab", { name: "Bilješka" }).click();
  await expect(panel).not.toContainText(note);
});

test("the student of a submitted work reads why a note can no longer be written", async ({ page }) => {
  await page.route("**/api/v1/works/*/revision-due", route => route.fulfill({ json: { returned: null } }));
  const made = await open(page, "student", 360);
  const panel = page.locator("[data-session-panel]");
  await expect(page.getByText("Rad je predan. Objašnjenja i bilješke više se ne mijenjaju.").first()).toBeVisible();
  await made.getByText("Sesije", { exact: true }).click();
  await made.locator("button[aria-pressed]").nth(3).click();
  await panel.getByRole("tab", { name: "Bilješka" }).click();
  await expect(panel).toContainText("Uz ovu sesiju nema bilješke.");
  await expect(panel.getByRole("button", { name: /bilješku/ })).toHaveCount(0);
});

test("comments appear at the revision they refer to and the teacher cannot write a student note", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await chapterWork(), "valid", [], [{
    threadId: "aaaaaaaa-0000-4000-8000-000000000001", commentId: "bbbbbbbb-0000-4000-8000-000000000001",
    position: 1, revision: 4, body: "Dopunite primjer.", authorRole: "teacher", isOwn: true,
    anchor: null, state: "open", createdWindow: "2026-12-10T10:05:00.000Z", deletedWindow: null,
  }]);
  await page.goto(path);
  const panel = page.locator("[data-session-panel]");
  await page.getByRole("button", { name: /^Komentari mentora,/ }).click();
  await expect(panel.locator("#rp-session")).toHaveText("Sesija 4");
  await panel.getByRole("tab", { name: /^Komentari/ }).click();
  await expect(panel).toContainText("Dopunite primjer.");
  await panel.getByRole("tab", { name: "Bilješka" }).click();
  await expect(panel.getByRole("button", { name: /Dodaj bilješku/ })).toHaveCount(0);
});

for (const width of [1440, 820, 390]) {
  test(`3-R05: both readers see the same voluntary phase and its correction at ${width}px`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const made = await open(page, "student", width, []);
    const panel = page.locator("[data-session-panel]");
    const shown = panel.locator("[data-phase-range]");
    const fourth = async () => {
      await made.getByText("Sesije", { exact: true }).click();
      await made.locator("button[aria-pressed]").nth(3).click();
      await expect(panel.getByRole("heading", { name: "Sesija 4" })).toBeVisible();
      await panel.getByRole("tab", { name: "Bilješka" }).click();
    };
    await fourth();
    await expect(shown).toContainText("Bez oznake");
    for (const [action, choice] of [["Dodaj", "Nacrt"], ["Uredi", "Revizija"]] as const) {
      await panel.getByRole("button", { name: `${action} bilješku, sesija 4` }).click();
      const dialog = page.getByRole("dialog", { name: "Bilješka uz sesiju 4" });
      await expect(dialog.getByRole("textbox")).toHaveValue("");
      for (const option of ["Nacrt", "Razrada", "Revizija", "Završna", "Bez oznake"]) {
        await expect(dialog.getByRole("button", { name: option, exact: true })).toBeVisible();
      }
      await dialog.getByRole("button", { name: choice, exact: true }).press("Space");
      const save = dialog.getByRole("button", { name: "Spremi" });
      await save.focus();
      await expect(save).toBeFocused();
      if (action === "Dodaj") await page.mouse.move(0, 0);
      else await save.hover();
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        await expect(save).toBeVisible();
        expect(await save.evaluate(el => el.matches(":hover"))).toBe(action === "Uredi");
        await axe(page, info, `phase-dialog-${action}-${width}-${theme}`, { singleDocument: true });
      }
      await save.press("Enter");
      await expect(dialog).toHaveCount(0);
      await expect(shown.locator("strong")).toHaveText(choice);
    }
    const route = `**/api/v1/works/${V4_DOCUMENT_ID}/event-explanations`;
    const confirmed = page.waitForResponse(response => response.request().method() === "GET" && response.url().endsWith(route.slice(2)));
    await page.reload();
    const evidence = await (await confirmed).json();
    expect(evidence.explanations).toEqual([
      expect.objectContaining({ eventId: "session-phase/3", text: "Nacrt", supersedes: null }),
      expect.objectContaining({ eventId: "session-phase/3", text: "Revizija", supersedes: evidence.explanations[0].explanationId }),
    ]);
    await fourth();
    const check = async (role: ReplayRole) => {
      await expect(shown.locator("strong")).toHaveText("Revizija");
      await shown.locator("summary").click();
      await expect(shown.locator("details p")).toContainText("Nacrt");
      for (const theme of ["light", "dark"] as const) {
        await setTheme(page, theme);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        await axe(page, info, `phase-${role}-${width}-${theme}`);
      }
      return shown.textContent();
    };
    const student = await check("student");
    // Serve the teacher the exact acknowledged rows, including the original explanation id.
    const { path } = await serveReplay(page, "teacher", await chapterWork(), "valid", [7, 11]);
    await page.route(route, r => {
      expect(r.request().method()).toBe("GET");
      return r.fulfill({ json: evidence });
    });
    await page.goto(path);
    await fourth();
    expect(await check("teacher")).toBe(student);
    await expect(panel.getByRole("button", { name: /bilješku/u })).toHaveCount(0);
  });
}
