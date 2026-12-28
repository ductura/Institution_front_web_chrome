import { createHash } from "node:crypto";
import { expect, test, type Page } from "./fixtures/test";
import { annotatedReplay, FIRST_PART, OWN_TEXT, SECOND_PART, serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, type V4Edit } from "../../../src/client/replay-record/replay-record-v4.fixture";

const append = (value: string): V4Edit => s => s.tr.insertText(value, s.doc.content.size - 1);

async function richRecord(page: Page) {
  const attachmentId = "aaaaaaa1-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const imageBase64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 16;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#c12676";
    context.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL().split(",")[1]!;
  });
  const bytes = Buffer.from(imageBase64, "base64");
  const attachmentSha256 = createHash("sha256").update(bytes).digest("hex");
  await page.route("**/api/v1/work-attachments/*", route => route.fulfill({ json: {
    attachmentId, attachmentSha256, imageBase64, mediaType: "image/png", byteSize: bytes.length, pixelWidth: 32, pixelHeight: 16,
  } }));
  const base = await annotatedReplay();
  const built = await buildRecordV4([
    [append(OWN_TEXT)],
    [append(FIRST_PART), { source: "unattributed", edit: append(SECOND_PART) }],
    [s => s.tr.addMark(1, 8, s.schema.marks.underline!.create()),
      s => s.tr.insert(s.doc.content.size - 1, s.schema.nodes.inlineFormula!.create({ tex: "x^{2}" }))],
    [s => s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({
      nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1", rows: [["A", "B"], ["12", "24"]],
      header: true, stripes: true, landscape: false,
    })), s => s.tr.insert(s.doc.content.size, s.schema.nodes.image!.create({
      attachmentId, attachmentSha256, nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2",
      title: "Pokus", widthPercent: 60, align: "center", landscape: false,
    }))],
  ]);
  // Only reuse annotations when the annotated prefix has exactly the same bytes.
  expect(built.segments.slice(0, 2)).toEqual(base.record.segments.slice(0, 2));
  return { ...base, total: 9, record: { ...base.record, segments: built.segments, head: built.head } };
}

/** Nine steps of the record: the table and the image are each shown with the step that writes their identifier. */
const LAST = 7;

test("both roles see the same annotated and rich revisions on phone and desktop", async ({ page }) => {
  test.setTimeout(120_000);
  const fixture = await richRecord(page);
  const player = page.locator("[data-rp-window]");
  const sheet = player.getByRole("document");
  const slider = player.getByLabel("Položaj u zapisu");
  const session = player.getByRole("tabpanel").locator('button[aria-current="step"]');
  const reference = new Map<number, unknown>();
  for (const role of ["student", "teacher"] as const) {
    const { path } = await serveReplay(page, role, fixture);
    for (const width of [390, 1440]) {
      await test.step(role + " " + width, async () => {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
        await page.goto(path + "?promjena=2");
        for (const [step, lane] of [[2, 2], [3, 2], [4, 3], [5, 3], [7, 4], [1, 1]] as const) {
          if (step !== 2) await slider.press(step === 1 ? "Home" : step === LAST ? "End" : "ArrowRight");
          await expect(slider).toHaveValue(String(step));
          await expect(player.locator("[data-play]")).toHaveAttribute("aria-pressed", "false");
          await expect(sheet).toContainText(OWN_TEXT);
          if (step < 3) await expect(sheet).not.toContainText(SECOND_PART.trim());
          else await expect(sheet).toContainText(SECOND_PART.trim());
          await expect(sheet.locator("u")).toHaveCount(step >= 4 ? 1 : 0);
          await expect(sheet.locator('[data-atom="inlineFormula"] math')).toHaveCount(step >= 5 ? 1 : 0);
          const picture = sheet.locator("canvas");
          if (step === LAST) {
            await expect(sheet.locator("table td")).toHaveText(["12", "24"]);
            await expect(picture).toBeVisible();
            expect(await picture.evaluate((c: HTMLCanvasElement) =>
              Array.from(c.getContext("2d")!.getImageData(0, 0, 1, 1).data))).toEqual([193, 38, 118, 255]);
          } else {
            await expect(sheet.locator("table,canvas")).toHaveCount(0);
          }
          if (width === 390) await player.locator("[data-rp-mobile-row]").click();
          await player.getByRole("tab", { name: /^Sesije/ }).click();
          await expect(session).toHaveAccessibleName(new RegExp("^Sesija " + lane + ","));
          await player.getByRole("tab", { name: /^Promjene/ }).click();
          const active = player.getByRole("region", { name: "Zapis promjena po skupinama" }).locator('button[aria-current="step"]');
          if (step === 2 || step === 3) await expect(active).toContainText("Prihvaćen prijedlog nastavnika");
          else await expect(active).not.toContainText("Prihvaćen prijedlog nastavnika");
          if (step === 3) await expect(active).toContainText("Vraćena verzija 2 kao verzija 6");
          const annotation = await active.textContent();
          if (width === 390) await player.getByRole("button", { name: "Zatvori tijek pisanja", exact: true }).click();
          const state = { annotation, blocks: await sheet.locator("[data-node-id]").evaluateAll(nodes =>
            nodes.map(node => [node.getAttribute("data-node-id"), node.textContent, node.getAttribute("data-focus")])) };
          if (!reference.has(step)) reference.set(step, state);
          else expect(state).toEqual(reference.get(step));
          await expect.poll(() => player.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
        }
      });
    }
  }
});
