import { test, expect } from "./fixtures/test";
import { settle } from "./a11y/check";
import { serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";

// 40 chapters, each two 300-word blocks. The last chapter is deleted and rewritten.
function paragraph(id: number, label: string): V4Edit {
  return state => {
    const tr = state.tr;
    if (id > 1) tr.split(state.doc.content.size - 1, 1, [{
      type: v4Schema.nodes.paragraph!, attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-" + String(id).padStart(12, "0") },
    }]);
    return tr.insertText(label + " " + "vrt ".repeat(299), tr.doc.content.size - 1);
  };
}

test("24,000 words, 42 sessions and a rewritten chapter", async ({ page }) => {
  test.setTimeout(150_000);
  const chapters = Array.from({length: 40}, (_, i) => [
    paragraph(2*i+1, "Naslov" + (i+1)), paragraph(2*i+2, "Zaključak" + (i+1)),
  ]);
  const removeChapter: V4Edit = state => {
    const doc = state.doc;
    return state.tr.delete(doc.content.size - doc.lastChild!.nodeSize - doc.child(doc.childCount-2).nodeSize, doc.content.size);
  };
  // A paragraph split also records the split and paragraph identity before the text edit.
  const built = await buildRecordV4([...chapters, [removeChapter], [paragraph(81, "Prerađeno"), paragraph(82, "Dovršeno")]]);
  expect(built.ends.at(-1)!.textContent.trim().split(/\s+/)).toHaveLength(24000);
  const { path } = await serveReplay(page, "teacher", { workId: V4_DOCUMENT_ID, total: 245, record: {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
  } });
  await page.setViewportSize({width:1440,height:900});
  const started = Date.now();
  await page.goto(path);
  const tracks = page.locator("[data-tracks]");
  await expect(tracks).toBeVisible({timeout:60_000});
  console.log("Tracks ready (ms)", Date.now() - started);
  await tracks.getByRole("button", {name:"Istraži promjene"}).click();
  const view = page.locator("[data-explore]");
  await expect(view.getByLabel("Filtriraj po sesiji").locator("option")).toHaveCount(43);
  await view.getByRole("searchbox").fill("Naslov40");
  await view.getByLabel("Vrsta promjene").selectOption("delete");
  await expect(view.getByText("Sesija 41, promjena 239")).toBeVisible();
  await view.getByLabel("Vrsta promjene").selectOption("");
  await view.getByRole("searchbox").fill("dovrseno");
  await expect(view.getByText("Sesija 42, promjena 245")).toBeVisible();
  await view.getByRole("button",{name:"Otvori u reprodukciji"}).click();
  const player = page.locator("[data-rp-window]");
  await expect(player.getByLabel("Pomak kroz cijeli rad")).toHaveValue("245");
  await expect(player.getByRole("document")).toContainText("Dovršeno");
  await expect(player.getByRole("document")).not.toContainText("Naslov40");
  await page.setViewportSize({width:390,height:844});
  await expect(player.getByLabel("Pomak kroz cijeli rad")).toHaveValue("245");
  await page.keyboard.press("Escape");
  await expect(view.getByRole("searchbox")).toHaveValue("dovrseno");
  // Rotating closes the side rail with a 220 ms translation of the page.
  // Measure the settled mobile layout, still requiring zero overflow.
  await settle(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
});
