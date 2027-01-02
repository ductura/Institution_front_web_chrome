import { GOLDEN_IDS, goldenRecord, type GoldenId } from "../../../src/client/replay-record/golden-records.fixture";
import { goldenSummary, PASTE_THRESHOLD, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", locale: "hr-HR", timezoneId: "Europe/Zagreb" });

// One edit per visible step, independent of the player's grouping and reconstruction.
// The object replacement character preserves the position of the inline formula.
// "=" changes a formula or a cell that is already there, so the paragraphs keep their text.
const formula = "\uFFFC";
const same = "=";
const plans: Record<GoldenId, { starts: number[]; edits: string[] }> = {
  honest: {
    starts: [1, 7],
    edits: ["Ogledni ", "uvod ", "u ", "temuu", "\b", ".", "\n", "Ogledna ", "razrada ", "teme."],
  },
  dictated: {
    starts: [1],
    edits: ["Ogledna izgovorena rečenica koja stiže odjednom.", " Druga ogledna izgovorena rečenica."],
  },
  team: {
    starts: [1, 5, 10],
    edits: ["Prvi ", "član ", "piše ", "uvod.", "\n", "Drugi ", "član ", "piše ", "razradu.", " ", "Prvi ", "član ", "dopunjuje."],
  },
  technical: {
    starts: [1],
    edits: ["Ogledni ", "zakon ", "glasi ", formula, ", ", "a ", "mjerenja ", "su ", "u ", "tablici.", "\n"],
  },
  built: {
    starts: [1],
    edits: ["Ogledni ", "zakon ", "glasi ", formula, same, same, "\n", same],
  },
  offline: {
    starts: [1],
    edits: ["Ogledni ", "tekst ", "pisan ", "bez ", "mreže.", " ", "Nastavak ", "bez ", "mreže."],
  },
};

function transcript(id: GoldenId) {
  const { starts, edits } = plans[id];
  let text = "";
  let cells: string[] = [];
  return edits.map((edit, i) => {
    if (edit !== same) text = edit === "\b" ? text.slice(0, -1) : text + edit;
    const table = (id === "technical" || id === "built") && edit === "\n";
    const corrected = edit === same && cells.length > 0;
    if (table || corrected) cells = ["Masa", "Sila", "2", "19,6", "4", id === "built" && table ? "29,2" : "39,2"];
    // The table comes with the text of its cells, from a source the record does not name.
    const tone = id === "dictated" || table ? "add" : corrected ? "replace" : edit === "\b" ? "delete"
      : edit === formula || edit === same ? "insert" : edit === "\n" ? "paragraph" : "type";
    return { text: text.split("\n"), cells, tone, changed: edit === same, session: starts.filter(n => n <= i + 1).length };
  });
}

for (const id of GOLDEN_IDS) {
  test("student and teacher see every change of the " + id + " record", async ({ page }) => {
    test.setTimeout(90_000);
    const { record, headHash, paragraphs, sessions } = await goldenRecord(id);
    expect(record.head?.segmentHash).toBe(headHash);
    const expected = transcript(id);
    expect(expected.at(-1)!.text.map(p => p.replace(formula, ""))).toEqual(paragraphs);
    const { documentId, sequenceTo } = JSON.parse(record.segments.at(-1)!) as { documentId: string; sequenceTo: number };
    const summary = goldenSummary(id);
    const fixture = { workId: documentId, record, total: sequenceTo, projection: { sessions, summary } };
    const player = page.locator("[data-rp-window]");
    const sheet = player.getByRole("document");
    const slider = player.getByLabel("Položaj u zapisu");
    const track = player.locator("[data-rp-track]");
    const active = player.getByRole("region", { name: "Zapis promjena po skupinama" }).locator('button[aria-current="step"]');
    const readText = () => sheet.locator("p[data-node-id]").evaluateAll(nodes => nodes.map(node => {
      const copy = node.cloneNode(true) as HTMLElement;
      copy.querySelectorAll('[data-atom="inlineFormula"]').forEach(atom => atom.replaceWith("\uFFFC"));
      return copy.textContent;
    }));
    const reference: unknown[] = [];
    for (const role of ["student", "teacher"] as const) {
      const { path } = await serveReplay(page, role, fixture);
      const [first, processRead] = await Promise.all([
        page.waitForResponse(r => r.request().method() === "POST"
          && r.url().endsWith("/api/v1/evidence/replay") && r.request().postDataJSON().from === 0),
        page.waitForResponse("**/api/v1/process-summary"),
        page.goto(path + "?promjena=1"),
      ]);
      expect((await first.json()).sessions).toEqual(sessions);
      expect(await processRead.json()).toEqual(summary);
      await expect(sheet).toBeVisible({ timeout: 20_000 });
      await expect(page.locator('[data-key="paste-big"]')).toContainText("više od " + PASTE_THRESHOLD + " znakova");
      await expect(slider).toHaveAttribute("max", String(expected.length));
      await player.getByRole("tab", { name: /^Promjene/ }).click();
      await expect(track.locator(".vr[data-tone]")).toHaveCount(expected.length);
      for (const [i, step] of expected.entries()) {
        await test.step(role + " " + (i + 1), async () => {
          if (i > 0) await slider.press("ArrowRight");
          await expect(slider).toHaveValue(String(i + 1));
          const position = "^Promjena " + (i + 1) + " od " + expected.length + ", sesija " + step.session + ", ";
          await expect(slider).toHaveAttribute("aria-valuetext", new RegExp(position));
          await expect(track.locator(".seg.tu b")).toHaveText(String(step.session));
          await expect(player).toHaveAttribute("data-look", step.tone);
          await expect(track.locator(".vr[data-tone]").nth(i)).toHaveAttribute("data-tone", step.tone);
          await expect(player.locator("[data-play]")).toHaveAttribute("aria-pressed", "false");
          await expect(active).toBeVisible();
          // An inserted or changed formula has no words of its own, but it is not formatting: the list names it.
          if (step.tone === "insert") await expect(active).toContainText(step.changed ? "Promijenjena formula" : "Dodana formula");
          await expect(page.locator("[data-pack]")).toHaveCount(0);
          await expect(track.locator(".ozn")).toHaveCount(0);
          await expect.poll(readText).toEqual(step.text);
          await expect(sheet.locator('[data-atom="inlineFormula"] math')).toHaveCount(step.text.some(p => p.includes(formula)) ? 1 : 0);
          await expect(sheet.locator("table th, table td")).toHaveText(step.cells);
          // The row's own target covers the whole row, so the fold of a changed cell must stand above it.
          if (step.tone === "replace" && step.cells.length > 0) {
            const fold = player.locator("details").filter({ hasText: "Tablica, redak" });
            await fold.locator("summary").click();
            await expect(fold).toHaveAttribute("open", "");
            await fold.locator("summary").click();
          }
          const state = {
            annotation: await active.textContent(),
            description: await active.getAttribute("aria-description"),
            position: await slider.getAttribute("aria-valuetext"),
            blocks: await sheet.locator("[data-node-id]").evaluateAll(nodes =>
              nodes.map(node => [node.getAttribute("data-node-id"), node.textContent, node.getAttribute("data-focus")])),
          };
          if (role === "student") reference.push(state);
          else expect(state).toEqual(reference[i]);
        });
      }
    }
  });
}
