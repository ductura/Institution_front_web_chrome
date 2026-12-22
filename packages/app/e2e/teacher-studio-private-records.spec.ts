import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "./fixtures/test";

// Run the actual review iframe. Its parent records actionable messages separately from private saves.
async function review(page: Page, tool: 14 | 16 | 20 | 21 | 25 | 28 | 60, title = "Test") {
  const shell = "/aplikacija/teacher-studio-records-test";
  await page.route("**" + shell, route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(shell);
  await page.evaluate(({ submitted, title }) => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0";
    frame.sandbox.add("allow-scripts", "allow-downloads");
    frame.src = "/aplikacija/studio60/studio.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      const actions: unknown[] = [];
      port.onmessage = ({ data }) => {
        if (data.type === "studio-save") document.body.dataset.notes = data.state;
        else {
          actions.push(data);
          document.body.dataset.actions = JSON.stringify(actions);
        }
      };
      const open = () => port.postMessage({
        type: "studio-init", title, version: 1, status: "ready", notes: {},
        defence: submitted ? { available: true, submitted, rounds: [], topics: [] } : undefined,
        blocks: [{ id: "first", text: "Prvi odlomak." }, { id: "second", text: "Drugi odlomak." }],
      });
      window.addEventListener("reopen-review", open);
      open();
    });
    document.body.append(frame);
  }, { submitted: tool === 14 || tool === 20 || tool === 21, title });
  const frame = page.frameLocator("iframe");
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  await search.fill(String(tool));
  await search.press("Enter");
  const click = (key: string) => frame.locator(`[data-do="${key}"]`).first().click();
  const actions = async () => JSON.parse(await page.locator("body").getAttribute("data-actions") ?? "[]");
  return { frame, click, actions };
}

test("the desk pins private tables by choice and reopens the exact dataset after restoring a layout", async ({ page }) => {
  const { frame, click, actions } = await review(page, 28);
  const search = frame.getByRole("searchbox");
  async function desk() {
    if (!await search.isVisible()) await frame.locator(".su-alati").click();
    await search.fill("51");
    await search.press("Enter");
  }
  await frame.locator("[data-sys=teacher]").click();
  for (const name of ["Prvi uzorak", "Drugi uzorak"]) {
    await click("ev-new-table");
    await frame.locator("#ev-name").fill(name);
    await frame.locator("#ev-raw").fill("Skupina;Broj\nA;12\nB;18");
    await click("ev-confirm-table");
  }
  await desk();
  const cards = frame.locator(".wt-tablecard");
  await expect(cards).toHaveCount(0);
  await frame.locator("#wt-kind").selectOption("table");
  const item = frame.locator("#wt-item");
  await expect(item.locator("option")).toHaveCount(2);
  await item.selectOption({ label: "Drugi uzorak" });
  await frame.locator(".wt-presets summary").click();
  await frame.locator("#wt-preset").fill("Za usporedbu");
  await frame.locator("[data-cols='1']").click();
  await expect(frame.locator("#wt-preset")).toHaveValue("Za usporedbu");
  await expect(item.locator("option:checked")).toHaveText("Drugi uzorak");
  await click("add");
  await click("save");
  await cards.locator("[data-do=remove]").click();
  await expect(cards).toHaveCount(0);
  await frame.locator(".wt-presets summary").click();
  await click("restore");
  await expect(cards).toContainText("Drugi uzorak");
  const evidence = cards.locator("[data-screen=evidence]");
  await evidence.click();
  const source = frame.locator("#ev-set");
  await source.selectOption({ label: "Prvi uzorak" });
  await desk();
  await evidence.click();
  await expect(source.locator("option:checked")).toHaveText("Drugi uzorak");
  expect(await actions()).toEqual([]);
});

test("a new teacher desk shows the linked table and respects a later manual removal", async ({ page }) => {
  const { frame, click, actions } = await review(page, 28);
  const open = async (n: string) => {
    await frame.locator(".su-alati").click();
    const search = frame.getByRole("searchbox");
    await search.fill(n);
    await search.press("Enter");
  };
  await frame.locator("[data-sys=teacher]").click();
  for (const name of ["Bez veze", "Povezana tablica"]) {
    await click("ev-new-table");
    await frame.locator("#ev-name").fill(name);
    await frame.locator("#ev-raw").fill("Skupina;Broj\nA;12\nB;18");
    await click("ev-confirm-table");
  }
  await frame.locator("#ev-attach").selectOption({ index: 1 });
  await click("ev-attach");
  await open("51");
  const cards = frame.locator(".wt-tablecard");
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("Povezana tablica");
  await cards.locator("[data-do=remove]").click();
  await open("28");
  await open("51");
  await expect(cards).toHaveCount(0);
  await expect(frame.locator("#wt-kind")).toBeVisible();
  expect(await actions()).toEqual([]);
});

test("unsent audio follows its paragraph across tools and stays out of saves", async ({ page }) => {
  const { frame, click, actions } = await review(page, 16);
  // A short, silent mono WAV.
  const buffer = Buffer.alloc(844, 128);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(8000, 24);
  buffer.writeUInt32LE(8000, 28);
  buffer.writeUInt16LE(1, 32);
  buffer.writeUInt16LE(8, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(buffer.length - 44, 40);
  const clip = { name: "Primjer.wav", mimeType: "audio/wav", buffer };
  const upload = frame.locator("#dcFile");
  const audio = frame.locator("#dcAudio");
  const paragraph = frame.locator("#dcParagraph");
  const text = frame.locator("#dcTranscript");
  const draft = "Podsjetnik uz prvi odlomak.";
  await text.fill(draft);
  await upload.setInputFiles(clip);
  await expect(audio).toBeVisible();
  await paragraph.selectOption({ index: 1 });
  await expect(audio).toBeHidden();
  await expect(text).toHaveValue("");
  await upload.setInputFiles(clip);
  await expect(audio).toBeVisible();
  await click("clearAudio");
  await paragraph.selectOption({ index: 0 });
  await expect(audio).toBeVisible();
  await click("goInk");
  const search = frame.getByRole("searchbox");
  if (!await search.isVisible()) await frame.locator(".su-alati").click();
  await search.fill("16");
  await search.press("Enter");
  await expect(audio).toBeVisible();
  await expect(text).toHaveValue(draft);
  await expect(frame.locator("#dcMsg")).toContainText("Poslušaj snimku");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Podsjetnik uz prvi|data:audio/);
  await click("sendAudio");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Podsjetnik uz prvi/);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /data:audio/);
  await expect(frame.locator(".dc-message audio")).toHaveCount(1);
  await paragraph.selectOption({ index: 1 });
  await expect(audio).toBeHidden();
  const saved = frame.locator(".dc-message");
  await expect(saved.locator(".d-quote")).toHaveText("Prvi odlomak.");
  await expect(saved.locator(".dc-pre")).toHaveText(draft);
  const sharing = saved.locator("[data-do=voiceActions]");
  await expect(sharing).toHaveAttribute("aria-expanded", "false");
  await sharing.press("Enter");
  await expect(saved.getByRole("button", { name: "Podijeli snimku" })).toBeFocused();
  await expect(saved.getByText(/Prijenos teksta ne uključuje zvuk/)).toBeVisible();
  expect(await actions()).toEqual([]);
  await saved.getByRole("button", { name: "Podijeli snimku" }).click();
  const initial = { nodeId: "first", quote: "Prvi odlomak.", note: draft, audio: "data:audio/wav;base64," + buffer.toString("base64") };
  await expect.poll(actions).toEqual([{ type: "studio-audio", initial }]);
  await paragraph.selectOption({ index: 0 });
  await expect(audio).toBeHidden();
  await expect(text).toHaveValue("");
  await sharing.click();
  await saved.getByRole("button", { name: "Pripremi tekst za studenta" }).click();
  await expect.poll(actions).toEqual([
    { type: "studio-audio", initial },
    { type: "studio-comment", id: "first", quote: "Prvi odlomak.", body: draft },
  ]);
});

test("reading a transferred copy does not replace the original paragraph or its unsent draft", async ({ page }) => {
  const { frame, click, actions } = await review(page, 16);
  const draft = "Privatno uz drugi odlomak.";
  const go = async (n: number) => {
    const search = frame.getByRole("searchbox");
    if (!await search.isVisible()) await frame.locator(".su-alati").click();
    await search.fill(String(n));
    await search.press("Enter");
  };
  await frame.locator("#dcParagraph").selectOption({ index: 1 });
  await frame.locator("#dcTranscript").fill(draft);
  for (const title of ["Prva kopija", "Druga kopija"]) {
    await go(7);
    await frame.locator("#d-packet").setInputFiles({
      name: "Prijenos.json", mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({
        format: "ductura.continue.1", title, selected: "first", offset: 0,
        chapters: [{ title: "Primjer", blocks: [{ id: "first", text: "Tekst iz druge datoteke." },
          { id: "second", text: "Ista oznaka u kopiji." }] }],
      })),
    });
    await click("preview");
    await expect(frame.locator("[data-sys=release]")).toBeVisible();
    await expect(frame.locator(".d-content")).toContainText("Tekst iz druge datoteke.");
    await expect(frame.locator(".d-content")).not.toContainText(draft);
  }
  await frame.locator(".su-alati").click();
  await expect(frame.locator(".d-local")).toContainText("Otvorena je kopija za čitanje.");
  await frame.locator("[data-sys=release]").click();
  await expect(frame.locator(".d-local")).toContainText("Pregled rada · bilješke su privatne.");
  await expect(frame.locator("[data-sys=release]")).toHaveCount(0);
  await go(16);
  await expect(frame.locator("#dcTranscript")).toHaveValue(draft);
  await expect(frame.locator(".dc-text")).toHaveText("Drugi odlomak.");
  await go(7);
  await expect(frame.locator('[data-do="preview"]')).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Privatno uz drugi|Tekst iz druge/);
  expect(await actions()).toEqual([]);
});

test("closing Studio inside a transferred copy preserves only the original review draft", async ({ page }) => {
  const { frame, click, actions } = await review(page, 16);
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  await frame.locator("#dcTranscript").fill("Nacrt izvornika");
  await frame.locator(".su-alati").click();
  await search.fill("7");
  await search.press("Enter");
  await frame.locator("#d-packet").setInputFiles({
    name: "Kopija.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      format: "ductura.continue.1", title: "Kopija", selected: "first", offset: 0,
      chapters: [{ title: "Primjer", blocks: [{ id: "first", text: "Preneseni sadržaj." }] }],
    })),
  });
  await click("preview");
  await expect(frame.locator("[data-sys=release]")).toBeVisible();
  await frame.getByRole("button", { name: "Zatvori Studio i vrati se na rad", exact: true }).click();
  await expect.poll(actions).toEqual([{ type: "studio-close" }]);
  await page.evaluate(() => { window.dispatchEvent(new Event("reopen-review")); });
  await expect(frame.locator(".d-local")).toContainText("bilješke su privatne");
  await expect(frame.locator("[data-sys=release]")).toHaveCount(0);
  await search.fill("16");
  await search.press("Enter");
  await expect(frame.locator("#dcTranscript")).toHaveValue("Nacrt izvornika");
  await expect(frame.locator(".dc-text")).toHaveText("Prvi odlomak.");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Nacrt izvornika|Preneseni sadržaj/);
});

test("empty voice comments focus the transcript and explain where the recording stays", async ({ page }) => {
  const { frame, actions } = await review(page, 16);
  await frame.locator("[data-do=sendAudio]").press("Enter");
  const field = frame.locator("#dcTranscript");
  await expect(field).toBeFocused();
  await expect(field).toHaveAccessibleDescription(/Prvo snimi poruku.*Zvuk ostaje u ovoj kartici/);
  expect(await actions()).toEqual([]);
});

test("a long work title keeps the voice note actions together and the full title accessible", async ({ page }) => {
  const title = "Prikaz istraživačkoga postupka u školi";
  const { frame, click } = await review(page, 16, title);
  await frame.locator("#dcTranscript").fill("Provjeri navod.");
  await click("sendAudio");
  const saved = frame.locator(".dc-message");
  await expect(saved.getByRole("button", { name: title, exact: true })).toHaveAttribute("title", title);
  for (const width of [320, 400, 1024, 1440]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => saved.locator(".d-between button").evaluateAll(async elements => {
      await document.fonts.ready;
      const card = elements[0]?.closest(".dc-message")?.getBoundingClientRect();
      if (!card || card.left < 0 || card.right > innerWidth) return false;
      const rects = elements.map(element => element.getBoundingClientRect());
      return rects.length === 3 && rects.every((rect, i) => rect.top === rects[0]!.top && rect.width >= 44 &&
        rect.left >= card.left && rect.right <= card.right &&
        (!i || rect.left >= rects[i - 1]!.right));
    })).toBe(true);
  }
});

test("sharing an older voice note targets its own paragraph and keeps the newer note private", async ({ page }) => {
  const { frame, click, actions } = await review(page, 16);
  await frame.locator("#dcTranscript").fill("Prvi prijepis.");
  await click("sendAudio");
  await frame.locator("#dcParagraph").selectOption({ index: 1 });
  await frame.locator("#dcTranscript").fill("Drugi prijepis.");
  await click("sendAudio");
  const cards = frame.locator(".dc-message");
  await expect(cards).toHaveCount(2);
  const older = cards.filter({ hasText: "Prvi prijepis." });
  const newer = cards.filter({ hasText: "Drugi prijepis." });
  await older.locator("[data-do=voiceActions]").click();
  await expect(newer.locator("[data-do=voiceActions]")).toHaveAttribute("aria-expanded", "false");
  await expect(newer.locator("[data-do=prepareTranscript]")).toBeHidden();
  expect(await actions()).toEqual([]);
  await older.getByRole("button", { name: "U komentar" }).click();
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "first", quote: "Prvi odlomak.", body: "Prvi prijepis." }]);
});

test("a text-only voice note opens the original paragraph in a comment draft", async ({ page }) => {
  const { frame, click, actions } = await review(page, 16);
  const body = "Provjeri navod.";
  await frame.locator("#dcTranscript").fill(body);
  await click("sendAudio");
  await frame.locator("#dcParagraph").selectOption({ index: 1 });
  const saved = frame.locator(".dc-message");
  await expect(saved.locator("audio, [data-do=shareVoice]")).toHaveCount(0);
  const transfer = saved.getByRole("button", { name: "U komentar", exact: true });
  const sharing = saved.locator("[data-do=voiceActions]");
  await expect(transfer).toBeHidden();
  await sharing.press("Enter");
  await expect(transfer).toBeFocused();
  await expect(transfer).toHaveAccessibleDescription("Prije slanja pregledaj komentar za studenta.");
  await transfer.press("Escape");
  await expect(sharing).toBeFocused();
  await expect(transfer).toBeHidden();
  const buttons = saved.locator(".d-between button");
  await expect(buttons).toHaveCount(3);
  for (const width of [320, 340, 360, 390, 400]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => buttons.evaluateAll(async elements => {
      await document.fonts.ready;
      elements[0]!.scrollIntoView({ block: "center" });
      const rects = elements.map(element => element.getBoundingClientRect());
      return rects.every((rect, index) => {
        const button = elements[index]!;
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        // The visible row is 43px high. Its hit area extends beyond both edges.
        return rect.top === rects[0]?.top && rect.width >= 44 && rect.height === 43 &&
          button.scrollWidth <= button.clientWidth &&
          [-22, 0, 22].every(offset => button.contains(document.elementFromPoint(x, y + offset)));
      });
    }), { message: `Voice note actions at ${width}px` }).toBe(true);
  }
  expect(await actions()).toEqual([]);
  await sharing.click();
  await transfer.click();
  await expect(sharing).toHaveAttribute("aria-expanded", "false");
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "first", quote: "Prvi odlomak.", body }]);
});

test("the private passport keeps save, cancel and the actions menu on one line on narrow phones", async ({ page }) => {
  const { frame, click } = await review(page, 60);
  await click("add");
  const actions = frame.locator(".wt-stage .d-row > button, .wt-stage .wt-actions > summary");
  await expect(actions).toHaveCount(3);
  for (const width of [320, 340, 349, 350, 360, 369, 370, 375, 390, 400, 736, 760]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => actions.evaluateAll(async buttons => {
      await document.fonts.ready;
      buttons[0]!.scrollIntoView({ block: "center" });
      return buttons.every((button, i) => {
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        return rect.height === 43 && [-22, 0, 22].every(offset => button.contains(document.elementFromPoint(x, y + offset))) &&
          rect.width >= 44 && button.scrollWidth <= button.clientWidth &&
          rect.top === buttons[0]!.getBoundingClientRect().top &&
          (!i || rect.left >= buttons[i-1]!.getBoundingClientRect().right);
      });
    }), { message: `Passport actions at ${width}px` }).toBe(true);
  }
});

test("a private passport entry stays private until a comment draft is requested", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  await expect(frame.locator(".wt-stage")).toContainText("Privatni zapis");
  await expect(frame.locator(".wt-passport")).not.toContainText(/Javni zapis|objema ulogama|javnih zapisa/);
  const body = "Dogovor o doradi drugog odlomka.";
  await frame.locator("#wt-entry").fill(body);
  await frame.locator("#wt-linked").selectOption({ index: 0 });
  await expect(frame.locator('[data-do="prepare-entry"]')).toBeHidden();
  await frame.locator(".wt-stage summary").click();
  await expect(frame.locator('[data-do="prepare-entry"]')).toHaveAccessibleName("Pripremi komentar");
  await click("prepare-entry");
  await expect(frame.getByText("Za komentar odaberi povezani odlomak.")).toBeVisible();
  expect(await actions()).toEqual([]);
  await frame.locator("#wt-linked").selectOption({ index: 2 });
  await click("publish");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Dogovor o doradi drugog odlomka/);
  await expect(frame.locator(".wt-band")).toContainText("Privatni zapisi · 1");
  const download = page.waitForEvent("download");
  await click("export");
  const exported = await readFile(await (await download).path(), "utf8");
  expect(exported).toContain("Privatni pregled nastavnika");
  expect(exported).toContain(body);
  expect(exported).not.toContain("javnih zapisa");
  expect(await actions()).toEqual([]);
  await expect(frame.locator('[data-do="prepare-record"]')).toBeHidden();
  await frame.locator(".wt-entry summary").click();
  await expect(frame.locator('[data-do="prepare-record"]')).toHaveAccessibleName("Pripremi komentar");
  await click("prepare-record");
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "second", quote: "Drugi odlomak.", body }]);
});

test("passport keyboard navigation follows incomplete fields and the newly added entry", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  const entry = frame.locator("#wt-entry");
  const publish = frame.locator("[data-do=publish]");
  await publish.press("Enter");
  await expect(entry).toBeFocused();
  await entry.fill("Prvi zapis");
  await frame.locator("#wt-linked").selectOption("");
  const menu = frame.locator(".wt-stage summary");
  await menu.press("Enter");
  await menu.press("Tab");
  await expect(frame.locator("[data-do=prepare-entry]")).toBeFocused();
  await frame.locator("[data-do=prepare-entry]").press("Escape");
  await expect(menu).toBeFocused();
  await expect(frame.locator("[data-do=prepare-entry]")).toBeHidden();
  await menu.press("Enter");
  await frame.locator("[data-do=prepare-entry]").press("Enter");
  await expect(frame.locator("#wt-linked")).toBeFocused();
  await expect(entry).toHaveValue("Prvi zapis");
  await publish.press("Enter");
  await expect(frame.locator(".wt-entry")).toBeFocused();
  await click("add");
  await entry.fill("Drugi zapis");
  await publish.press("Enter");
  await expect(frame.locator(".wt-entry")).toHaveCount(2);
  await expect(frame.locator(".wt-entry").last()).toBeFocused();
  await expect(frame.locator(".wt-entry").last()).toContainText("Drugi zapis");
  expect(await actions()).toEqual([]);
});

test("passport actions prepare the chosen saved entry without using the latest draft", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const { frame, click, actions } = await review(page, 60);
  for (const index of [1, 2]) {
    await click("add");
    await frame.locator("#wt-entry").fill("Zapis " + index);
    await frame.locator("#wt-linked").selectOption({ index });
    await click("publish");
  }
  await click("add");
  await frame.locator("#wt-entry").fill("Nespremljeno");
  const entries = frame.locator(".wt-entry");
  await entries.last().locator("summary").click();
  await entries.first().locator("summary").click();
  await expect(entries.last().locator("[data-do=prepare-record]")).toBeHidden();
  const action = entries.first().locator("[data-do=prepare-record]");
  await expect(action).toBeInViewport({ ratio: 0.99 });
  await action.click();
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "first", quote: "Prvi odlomak.", body: "Zapis 1" }]);
  await expect(frame.locator("#wt-entry")).toHaveValue("Nespremljeno");
});

test("a saved passport entry separates its paragraph link from the comment on phones", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  await frame.locator("#wt-entry").fill("Dogovor o doradi.");
  await click("publish");
  const controls = frame.locator(".wt-entry [data-do=wt-jump], .wt-entry .wt-actions > summary");
  await expect(controls).toHaveCount(2);
  for (const width of [320, 400, 735, 736, 760, 821, 900]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => controls.evaluateAll(async buttons => {
      await document.fonts.ready;
      buttons[0]!.scrollIntoView({ block: "center" });
      const [jump, comment] = buttons.map(button => button.getBoundingClientRect());
      if (!jump || !comment) return false;
      const fullTargets = buttons.every(button => {
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        if (innerWidth > 760) return rect.height >= 44;
        return rect.height === 43 && [-22, 0, 22].every(offset => button.contains(document.elementFromPoint(x, y + offset)));
      });
      return fullTargets && jump.width >= 44 && comment.width >= 44 &&
        comment.left >= jump.right + 8 && comment.right <= window.innerWidth &&
        jump.top < comment.bottom && comment.top < jump.bottom;
    }), { message: `Saved passport actions at ${width}px` }).toBe(true);
  }
  expect(await actions()).toEqual([]);
});

test("the focused passport filter stays visible when the mobile timeline changes height", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const { frame } = await review(page, 60);
  const filter = frame.locator("#wt-phase");
  for (const phase of ["version", "all"]) {
    await filter.selectOption(phase);
    await expect(filter).toBeFocused();
    await expect(filter).toBeInViewport({ ratio: 0.99 });
  }
});

test("the passport keeps unsaved text and the selected paragraph through filtering without exporting them", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  const entry = frame.locator("#wt-entry");
  const body = "Neobjavljena <ideja> za obranu.";
  await frame.locator("#wt-stage").selectOption("defense");
  const first = await frame.locator("#wt-linked").inputValue();
  await frame.locator("#wt-linked").selectOption({ index: 2 });
  const second = await frame.locator("#wt-linked").inputValue();
  expect(second).not.toBe(first);
  await entry.fill(body);
  await frame.locator("#wt-phase").selectOption("version");
  await expect(entry).toHaveValue(body);
  await expect(frame.locator("#wt-stage")).toHaveValue("defense");
  await expect(frame.locator("#wt-linked")).toHaveValue(second);
  const download = page.waitForEvent("download");
  await click("export");
  expect(await readFile(await (await download).path(), "utf8")).not.toContain("Neobjavljena");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Neobjavljena/);
  expect(await actions()).toEqual([]);
  await click("cancel");
  await click("add");
  await expect(entry).toHaveValue("");
  await expect(frame.locator("#wt-linked")).toHaveValue(first);
  await entry.fill("Gotovo");
  await click("publish");
  await click("add");
  await expect(entry).toHaveValue("");
});

test("switching passport milestones isolates drafts and cancel only clears the active one", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  const reviewButton = frame.locator('[data-do="add"][data-id="review"]');
  const defenseButton = frame.locator('[data-do="add"][data-id="defense"]');
  const entry = frame.locator("#wt-entry");
  const linked = frame.locator("#wt-linked");
  const stage = frame.locator("#wt-stage");
  await reviewButton.click();
  await linked.selectOption("");
  await entry.fill("Privatni dogovor");
  await defenseButton.click();
  await expect(entry).toHaveValue("");
  await linked.selectOption({ index: 2 });
  const second = await linked.inputValue();
  await entry.fill("Tekst za obranu");
  await stage.selectOption("review");
  await expect(stage).toBeFocused();
  await expect(entry).toHaveValue("Privatni dogovor");
  await expect(linked).toHaveValue("");
  await click("cancel");
  await expect(defenseButton).toBeFocused();
  await reviewButton.click();
  await expect(entry).toHaveValue("");
  await defenseButton.click();
  await expect(linked).toHaveValue(second);
  await expect(entry).toHaveValue("Tekst za obranu");
  await click("publish");
  await expect(frame.locator(".wt-timeline")).toContainText("Tekst za obranu");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Privatni dogovor/);
  expect(await actions()).toEqual([]);
});

test("preparing a comment directly from the passport does not publish or add a milestone", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  await frame.locator("#wt-entry").fill("Nacrt komentara.");
  await frame.locator(".wt-stage summary").click();
  await click("prepare-entry");
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "first", quote: "Prvi odlomak.", body: "Nacrt komentara." }]);
  await expect(frame.locator(".wt-band")).toContainText("Privatni zapisi · 0");
});

test("a hint exercise on a submitted paper stays private with no pending student request", async ({ page }) => {
  const { frame, actions } = await review(page, 14);
  await frame.locator("#cc-prompt").fill("Što se zaključuje?");
  await frame.locator("#cc-hint-1").fill("Usporedi uvod i zaključak.");
  await frame.locator("#cc-transfer").fill("Pronađi još jedan primjer.");
  await frame.locator("[data-do=cc-hint-create]").press("Enter");
  await expect(frame.locator(".cc-choice[aria-pressed=true]")).toBeFocused();
  await expect(frame.getByText("Rad je predan. Vježba je privatna.")).toBeVisible();
  await expect(frame.locator('[data-do="cc-hint-invite"]')).toHaveCount(0);
  await expect(frame.locator(".cc-wrap")).not.toContainText("Čeka se studentski odgovor.");
  expect(await actions()).toEqual([]);
});

test("a submitted preparation point makes the private decision clear before confirmation", async ({ page }) => {
  const { frame, click, actions } = await review(page, 20);
  await frame.locator("#cc-focus").fill("Dopuni uvod.");
  await click("cc-ready-save");
  const notice = "Rad je predan. Odluka ostaje privatna.";
  const confirm = frame.locator('[data-do="cc-ready-ok"]');
  await expect(confirm).toHaveAccessibleDescription(notice);
  await confirm.focus();
  await expect(frame.getByText(notice)).toBeVisible();
  await frame.locator("#cc-comment").fill("Dodatna napomena.");
  await expect(frame.getByText(notice)).toBeVisible();
  await confirm.click();
  await expect(frame.getByText(notice)).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Dodatna napomena/);
  expect(await actions()).toEqual([]);
});

test("both submitted rehearsal questions report no answer without implying a student invitation", async ({ page }) => {
  const { frame, actions } = await review(page, 21);
  await frame.locator("#cc-question").fill("Koja je metoda?");
  await frame.locator("#cc-premise").fill("Drugi uzorak.");
  await frame.locator("#cc-what").fill("Što se mijenja?");
  await frame.locator("[data-do=cc-save-q]").press("Enter");
  await expect(frame.locator(".cc-pills button[aria-pressed=true]")).toBeFocused();
  for (const key of ["cc-main", "cc-alt"]) {
    const toggle = frame.locator(`[data-do="${key}"]`);
    await toggle.click();
    await toggle.press("Enter");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(frame.locator(".cc-wrap .d-tag").filter({ hasText: "Bez odgovora" })).toBeVisible();
    await expect(frame.getByText("Rad je predan. Vježba je privatna.")).toBeVisible();
    await expect(frame.locator('[data-do="cc-def-invite"]')).toHaveCount(0);
  }
  expect(await actions()).toEqual([]);
});

test("agreeing as a second mentor only prepares the final instruction on explicit request", async ({ page }) => {
  const { frame, click, actions } = await review(page, 25);
  await frame.locator("#cc-anchor").selectOption({ index: 1 });
  await frame.locator("#cc-partner").fill("Komentor");
  await frame.locator("#cc-topic").fill("Tema");
  await frame.locator("#cc-lead").fill("Prva privatna bilješka.");
  await expect(frame.getByText("Vježba je privatna. Pišeš oba prijedloga.")).toBeVisible();
  await frame.locator("[data-do=cc-pair-create]").press("Enter");
  await expect(frame.locator("#cc-view")).toBeFocused();
  const switchTo = async (role: string) => {
    const toggle = frame.locator(`[data-do="cc-side"][data-ccid="${role}"]`);
    await toggle.press("Space");
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  };
  await frame.locator("#cc-view").fill("Druga privatna bilješka.");
  await switchTo("lead");
  await expect(frame.locator("#cc-view")).toHaveCount(0);
  await switchTo("second");
  await expect(frame.locator("#cc-view")).toHaveValue("Druga privatna bilješka.");
  await click("cc-view");
  const body = "Pojasni zaključak u drugom odlomku.";
  await frame.locator("#cc-consensus").fill(body);
  await switchTo("lead");
  await expect(frame.locator("#cc-consensus")).toHaveValue("");
  await frame.locator("#cc-consensus").fill("Nedovršeni prijedlog");
  await switchTo("second");
  await expect(frame.locator("#cc-consensus")).toHaveValue(body);
  await click("cc-propose");
  await click("cc-other");
  await frame.locator("#cc-objection").fill("Vratiti na doradu?");
  await switchTo("second");
  await expect(frame.locator("#cc-objection")).toHaveCount(0);
  await switchTo("lead");
  await expect(frame.locator("#cc-objection")).toHaveValue("Vratiti na doradu?");
  await click("cc-agree");
  await expect(frame.locator(".cc-wrap")).toContainText("Uputa je privatna.");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /"final":"Pojasni zaključak/);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Nedovršeni prijedlog|Vratiti na doradu/);
  expect(await actions()).toEqual([]);
  await click("cc-pair-comment");
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "second", quote: "Drugi odlomak.", body }]);
});

test("the sample passport retains its shared-role copy and actions", async ({ page }) => {
  await page.goto("/aplikacija/studio60/index.html?studio=passport");
  await page.locator('[data-do="add"]').first().click();
  await expect(page.locator(".wt-stage")).toContainText("Javni zapis");
  await expect(page.locator(".wt-stage")).toContainText("vidljiv objema ulogama");
  await expect(page.locator('[data-do="prepare-entry"]')).toHaveCount(0);
});
