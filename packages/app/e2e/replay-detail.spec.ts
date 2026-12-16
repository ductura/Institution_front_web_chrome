import { test, expect } from "./fixtures/test";
import { serveReplay } from "./fixtures/replay-annotations";
import { buildRecordV4, type V4Edit, V4_DOCUMENT_ID, V4_START_JCS, v4Schema } from "../../../src/client/replay-record/replay-record-v4.fixture";

const append = (value: string): V4Edit => state => state.tr.insertText(value, state.doc.content.size - 1);

for (const role of ["student", "teacher"] as const) {
  test(role + " reveals session changes from the left, keeping paste, deletion and formatting distinct", async ({page}) => {
    const paste = " Rad u vrtu. ".repeat(800);
    const record = await buildRecordV4([
      [append("Prva riječ. "), append("Druga rečenica. "), append("Kraj.")],
      [{ source: "paste", edit: append(paste) }],
      [state => state.tr.delete(state.doc.content.size - 11, state.doc.content.size - 1)],
      [state => state.tr.addMark(1, 5, v4Schema.marks.bold!.create())],
    ]);
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 6, record: {
      startDocument: V4_START_JCS, segments: record.segments, head: record.head, resumeDocuments: {},
    } });
    await page.setViewportSize(role === "student" ? {width:390,height:844} : {width:1440,height:900});
    await page.goto(path);
    await page.getByRole("button", {name:"Istraži promjene"}).click();
    const details = page.locator("#rp-details > details");
    await details.locator("summary").first().click();
    const line = details.locator("[data-lane]");
    const paragraph = line.locator("[data-written]");
    await expect(paragraph).toHaveText("Prva riječ.", {useInnerText:true});
    await details.getByLabel("Promjena u sesiji").press("End");
    await expect(paragraph).toHaveText(/Kraj/, {useInnerText:true});
    await details.getByRole("button", {name:"Reproduciraj samo sesiju 1"}).click();
    await expect(paragraph).toHaveText("", {useInnerText:true});
    expect(await line.evaluate(el => el.scrollLeft)).toBe(0);
    await expect(paragraph).toHaveText(/Kraj/, {useInnerText:true});
    const select = (n: number) => details.getByRole("button", {name:"Sesija " + n, exact:true}).click();
    await select(2);
    await expect(line.locator("mark").first()).toBeVisible();
    await expect.poll(() => line.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await select(3);
    await expect(line.locator("del").first()).toBeVisible();
    await select(4);
    await expect(paragraph).toHaveText("U ovoj sesiji nema promjena teksta.", {useInnerText:true});
    await expect(page.locator("[data-rp-window]")).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  });
}
