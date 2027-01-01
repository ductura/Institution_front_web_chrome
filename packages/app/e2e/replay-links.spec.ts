import { mkdirSync } from "node:fs";
import { buildRecordV4, V4_DOCUMENT_ID, V4_START_JCS, V4_SECOND_NODE_ID, v4Start } from "../../../src/client/replay-record/replay-record-v4.fixture";
import { setTheme } from "./a11y/check";
import { CITED_SOURCE, serveReplay } from "./fixtures/replay-annotations";
import { expect, test } from "./fixtures/test";

for (const role of ["student", "teacher"] as const) {
  for (const width of [360, 1440]) {
    test(`${role} follows a reference to a heading and back at the same replay step, ${width}px`, async ({ page }) => {
      const { segments, head } = await buildRecordV4([[
        s => s.tr.insertText("Vidi poglavlje ", 1),
        s => s.tr.insert(s.doc.content.size, s.schema.nodes.heading!.create(
          { level: 1, nodeId: V4_SECOND_NODE_ID }, s.schema.text("Ogledni rezultati"))),
        s => s.tr.insert(s.doc.firstChild!.nodeSize - 1, s.schema.nodes.crossReference!.create({ targetId: V4_SECOND_NODE_ID })),
      ]]);
      const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 4,
        record: { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} } });
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      await page.goto(path + "?promjena=4");
      const player = page.locator("[data-rp-window]");
      const slider = player.getByLabel("Položaj u zapisu");
      await expect(slider).toHaveValue("4");
      await player.locator("[data-open-paragraph]").first().click();
      const dialog = player.locator("#rp-paragraph");
      const outgoing = dialog.getByRole("heading", { name: "Kamo se upućuje odavde" });
      await expect(outgoing).toBeVisible();
      await dialog.getByRole("button", { name: /Redni broj bloka u radu: 2.*Ogledni rezultati/ }).click();
      await expect(dialog.getByRole("heading", { name: "Odakle se upućuje ovamo" })).toBeVisible();
      await dialog.getByRole("button", { name: /Redni broj bloka u radu: 1.*Vidi poglavlje/ }).click();
      await expect(outgoing).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(slider).toHaveValue("4");
    });
  }
}

for (const role of ["student", "teacher"] as const) {
  test(`${role} sees only the source, note and anchored comment of the displayed version`, async ({ page }) => {
    const quote = "Ogledni odlomak.";
    const note = "Primjer bilješke o potoku.";
    const { segments, head } = await buildRecordV4([[
      s => s.tr.insertText(quote, 1),
      s => s.tr.setDocAttribute("sources", [CITED_SOURCE])
        .insert(s.doc.content.size - 1, s.schema.nodes.citation!.create({ sourceId: CITED_SOURCE.id, locator: "7" })),
      s => s.tr.insert(s.doc.content.size - 1, s.schema.nodes.footnote!.create({ text: note })),
    ]]);
    const comment = {
      threadId: "00000000-0000-4000-8000-0000000000d1", commentId: "00000000-0000-4000-8000-0000000000d2",
      position: 1, authorRole: "teacher", isOwn: role === "teacher", body: "Ogledni komentar.",
      anchor: { nodeId: v4Start.firstChild!.attrs.nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length },
      state: "open", revision: 1, createdWindow: "2026-12-09T10:00:00.000Z", deletedWindow: null,
    };
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 4,
      record: { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} } }, "valid", [], [comment]);
    const width = role === "student" ? 360 : 1440;
    await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
    await page.goto(path + "?promjena=4");
    const player = page.locator("[data-rp-window]");
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("4");
    await player.locator("[data-open-paragraph]").first().click();
    const dialog = player.locator("#rp-paragraph");
    await expect(dialog).toContainText(CITED_SOURCE.title);
    await expect(dialog).toContainText(note);
    await expect(dialog).toContainText("Komentar broj 1");
    await expect(dialog).toContainText("Bez promjene odlomka nakon komentara.");
    await expect(dialog).not.toContainText(comment.body);
    await dialog.getByText("Komentar broj 1").scrollIntoViewIfNeeded();
    if (process.env.SNIMKE) {
      mkdirSync(process.env.SNIMKE, { recursive: true });
      await page.screenshot({ path: `${process.env.SNIMKE}/r150-${role}-${width}.png` });
    }
    // Each link leads to its target.
    await dialog.getByRole("button", { name: "Komentar broj 1" }).click();
    await expect(dialog).toContainText(comment.body);
    await dialog.getByRole("button", { name: new RegExp(CITED_SOURCE.title) }).click();
    await expect(dialog.locator(`#rp-source-${CITED_SOURCE.id}`)).toBeFocused();
    if (process.env.SNIMKE) {
      for (const [w, theme] of [[1440, "light"], [1440, "dark"], [390, "light"], [390, "dark"]] as const) {
        await page.setViewportSize({ width: w, height: 900 });
        await setTheme(page, theme);
        await dialog.locator(`#rp-source-${CITED_SOURCE.id}`).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `${process.env.SNIMKE}/veze-${role}-${w}-${theme === "light" ? "svijetla" : "tamna"}.png` });
      }
    }
    await dialog.locator("[data-notes-links] button").click();
    await expect(dialog).toHaveCount(0);
    await expect(player.locator(":focus")).toContainText(note);
  });
}

for (const role of ["student", "teacher"] as const) {
  test(`${role} is led from a comment to the first later change of its paragraph`, async ({ page }) => {
    const quote = "Ogledni odlomak.";
    const { segments, head } = await buildRecordV4([
      [s => s.tr.insertText(quote, 1)],
      [s => s.tr.insertText(" Dopunjen.", 1 + quote.length)],
      [s => s.tr.insertText(" Još jednom.", s.doc.content.size - 1)],
    ]);
    const comment = {
      threadId: "00000000-0000-4000-8000-0000000000d1", commentId: "00000000-0000-4000-8000-0000000000d2",
      position: 1, authorRole: "teacher", isOwn: role === "teacher", body: "Ogledni komentar.",
      anchor: { nodeId: v4Start.firstChild!.attrs.nodeId, quote, prefix: "", suffix: "", startHint: 0, endHint: quote.length },
      state: "open", revision: 1, createdWindow: "2026-12-09T10:00:00.000Z", deletedWindow: null,
    };
    const { path } = await serveReplay(page, role, { workId: V4_DOCUMENT_ID, total: 3,
      record: { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} } }, "valid", [], [comment]);
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await page.goto(path + "?promjena=1");
      const player = page.locator("[data-rp-window]");
      const slider = player.getByLabel("Položaj u zapisu");
      await expect(slider).toHaveValue("1");
      await player.locator("[data-open-paragraph]").first().click();
      const later = player.getByRole("button", { name: "Prva kasnija promjena odlomka: 2" });
      await later.scrollIntoViewIfNeeded();
      if (process.env.SNIMKE) {
        mkdirSync(process.env.SNIMKE, { recursive: true });
        for (const theme of ["light", "dark"] as const) {
          await setTheme(page, theme);
          await page.screenshot({ path: `${process.env.SNIMKE}/komentar-${role}-${width}-${theme === "light" ? "svijetla" : "tamna"}.png` });
        }
      }
      await later.click();
      await expect(slider).toHaveValue("2");
    }
  });
}
