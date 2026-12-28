import { expect, test, type Page } from "./fixtures/test";

// Exercise the real sandbox and its message channel with a synthetic verified snapshot.
// The authenticated host and the revision-checked save endpoint are covered in teacher-work.
async function openReview(page: Page, version: number | "empty" = 1, lastParagraph = "Uvjeti rasta utječu na prinos.", extraChapter = false, notes: object = {}) {
  const shell = "/aplikacija/teacher-studio-research-test";
  await page.route("**" + shell, route => route.fulfill({
    contentType: "text/html; charset=utf-8", body: '<html lang="hr"><body></body></html>',
  }));
  await page.goto(shell);
  await page.evaluate(({ version, lastParagraph, extraChapter, notes }) => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:none";
    frame.sandbox.add("allow-scripts", "allow-downloads");
    frame.src = "/aplikacija/studio60/studio.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      port.onmessage = ({ data }) => {
        if (data.type === "studio-save") {
          document.body.dataset.notes = data.state;
          document.body.dataset.ticket = String(data.ticket);
        }
        else {
          document.body.dataset.action = data.type;
          document.body.dataset.preview = data.body;
          if (data.type === "studio-comment" || data.type === "studio-index-jump") document.body.dataset.target = data.id;
          if (data.type === "studio-replay") document.body.dataset.target = data.nodeId;
        }
      };
      window.addEventListener("test-reopen-work", event => {
        port.postMessage({ type: "studio-hide" });
        port.postMessage({ type: "studio-init", title: "Test", version, status: "ready", notes: {},
          defence: { available: true, submitted: false, topics: [], rounds: [] },
          blocks: (event as CustomEvent).detail });
      });
      window.addEventListener("test-replay-return", () => {
        port.postMessage({ type: "studio-resume", from: "replay" });
      });
      window.addEventListener("test-discussion", event => {
        port.postMessage({ type: "studio-defence", feed: (event as CustomEvent).detail });
      });
      window.addEventListener("test-save-status", event => {
        port.postMessage({ type: "studio-status", ...(event as CustomEvent).detail });
      });
      if (version === "empty") window.addEventListener("test-first-text", () => {
        port.postMessage({ type: "studio-first-text", title: "Novi naslov", blocks: [{ id: "1", text: "Uvod", level: 1 }, { id: "2", text: lastParagraph }] });
      });
      port.postMessage({
        type: "studio-init", title: "Test", version: version === "empty" ? undefined : version, status: "ready", notes,
        defence: { available: true, submitted: false, topics: [], rounds: [] },
        blocks: version === "empty" ? [] : [
          { id: "1", text: "Uvod", level: 1 },
          { id: "2", text: "Na uzorku 12 i 8 biljaka prosjek je 10." },
          { id: "3", text: lastParagraph },
          ...(extraChapter ? [{ id: "4", text: "Rezultati", level: 1 }, { id: "5", text: "Prinos se povećao." }] : []),
        ],
        indexItems: extraChapter ? [
          { id: "a1", kind: "figure", caption: "Presjek tla", after: 0, section: "1" },
          { id: "a2", kind: "table", caption: "Prinosi", after: 2, section: "4" },
          { id: "a3", kind: "formula", caption: "a+b", after: 3, section: "4" },
        ] : [],
        sources: [{ id: "s01", name: "Ogledni izvor", who: "I. Ogledni", year: "2020", blocks: ["2"] }],
      });
    });
    document.body.appendChild(frame);
  }, { version, lastParagraph, extraChapter, notes });
  const frame = page.frameLocator("iframe");
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  const click = (key: string) => frame.locator('[data-do="' + key + '"]').first().click();
  async function go(tool: number) {
    if (!await search.isVisible() && await frame.locator(".su-alati").isVisible()) await frame.locator(".su-alati").click();
    await search.fill(String(tool));
    await search.press("Enter");
  }
  return { frame, click, go };
}

test("mentor replay opens from the Više window and returns focus without losing the search", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 });
  const { frame } = await openReview(page, "empty");
  const replay = frame.getByRole("button", { name: "Reprodukcija rada", exact: true });
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  const more = frame.getByRole("button", { name: "Više", exact: true });
  // The header holds no replay button any more; the same action is the first row of the Više window.
  await expect(frame.locator(".su-glava > [data-sys=work-replay]")).toHaveCount(0);
  await more.click();
  await expect(replay).toBeDisabled();
  await page.keyboard.press("Escape");
  await search.fill("24");
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await more.click();
  await expect(replay).toBeEnabled();
  await page.keyboard.press("Escape");
  for (const width of [375, 1440, 400]) {
    await page.setViewportSize({ width, height: 750 });
    await more.click();
    await expect(replay).toBeInViewport();
    expect((await replay.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await page.keyboard.press("Escape");
    await expect(replay).toBeHidden();
  }
  await page.setViewportSize({ width: 375, height: 750 });
  await more.click();
  await replay.click();
  await expect(page.locator("body")).toHaveAttribute("data-action", "studio-replay");
  await expect(page.locator("body")).toHaveAttribute("data-target", "2");
  await page.evaluate(() => window.dispatchEvent(new Event("test-replay-return")));
  // The row that opened the replay closed with the Više window, so focus goes back to the button that opens it.
  await expect(more).toBeFocused();
  await expect(search).toHaveValue("24");
});

test("mentor replay opened from the keyboard returns focus to the Više button", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 750 });
  const { frame } = await openReview(page, "empty");
  const replay = frame.getByRole("button", { name: "Reprodukcija rada", exact: true });
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  const more = frame.getByRole("button", { name: "Više", exact: true });
  await search.fill("24");
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(replay).toBeEnabled();
  await replay.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("body")).toHaveAttribute("data-action", "studio-replay");
  await page.evaluate(() => window.dispatchEvent(new Event("test-replay-return")));
  await expect(more).toBeFocused();
  await expect(search).toHaveValue("24");
});

for (const way of ["frame focus", "a click"]) {
  test("the return message arrives before the frame has focus, then " + way, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { frame } = await openReview(page, "empty");
    const replay = frame.getByRole("button", { name: "Reprodukcija rada", exact: true });
    const more = frame.getByRole("button", { name: "Više", exact: true });
    const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
    await search.fill("24");
    await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
    await more.click();
    await replay.click();
    await expect(page.locator("body")).toHaveAttribute("data-action", "studio-replay");
    // The screen above the frame holds the focus, and the button that opens the Više window (the replay row closed with it) is no longer active.
    await more.evaluate(button => {
      button.blur();
      button.addEventListener("focus", () => button.setAttribute("data-returned", ""));
      window.addEventListener("studio-defence", () => button.setAttribute("data-handled", ""));
    });
    await page.evaluate(() => {
      const close = document.createElement("button");
      document.body.append(close);
      close.focus();
    });
    await expect.poll(() => more.evaluate(() => document.hasFocus())).toBe(false);
    // The second message on the same port shows that the first one has been handled.
    await page.evaluate(() => {
      window.dispatchEvent(new Event("test-replay-return"));
      window.dispatchEvent(new CustomEvent("test-discussion", { detail: { rounds: [] } }));
    });
    await expect(more).toHaveAttribute("data-handled", "");
    await expect(more).not.toHaveAttribute("data-returned", "");
    if (way === "a click") {
      await search.click();
      await expect(search).toBeFocused();
      await expect(more).not.toHaveAttribute("data-returned", "");
    } else {
      await page.evaluate(() => document.querySelector("iframe")!.focus());
      await expect(more).toBeFocused();
    }
  });
}

test("the first paragraph waits for the teacher menu to close by Escape or outside click", async ({ page }) => {
  for (const dismiss of ["escape", "outside"]) {
    const { frame, go } = await openReview(page, "empty");
    await go(13);
    const teacher = frame.locator("[data-sys=teacher]");
    const note = frame.locator("#as-blind-note");
    await teacher.click();
    await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
    await expect(frame.locator(".d-toast")).toHaveText("Stigao je prvi odlomak rada.");
    await expect(frame.locator("#d-teacher")).toBeVisible();
    await expect(note).toHaveCount(0);
    if (dismiss === "escape") await page.keyboard.press("Escape");
    // The Više window is modal: a click outside it lands on its backdrop, here the corner of the screen.
    else await page.mouse.click(4, 4);
    await expect(frame.locator("#d-teacher")).toBeHidden();
    await expect(note).toBeVisible();
    await expect(frame.locator(".as-blind-line")).toContainText("Uvjeti rasta utječu na prinos.");
    if (dismiss === "escape") await expect(teacher).toBeFocused();
    await expect(page.locator("body")).not.toHaveAttribute("data-notes", /.+/);
  }
});

test("the first paragraph enables the toolbar without resetting the directory search", async ({ page }) => {
  const { frame } = await openReview(page, "empty");
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  await search.fill("24");
  await search.press("ArrowLeft");
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(frame.locator(".d-toast")).toHaveText("Stigao je prvi odlomak rada.");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("24");
  await expect(search).toHaveJSProperty("selectionStart", 1);
  await expect(frame.locator(".su-popis button:not([hidden])")).toHaveAttribute("data-dgo", "hypotheses");
  await frame.locator("[data-sys=teacher]").click();
  await frame.locator("[data-sys=comment]").click();
  await expect(page.locator("body")).toHaveAttribute("data-action", "studio-comment");
  await expect(page.locator("body")).toHaveAttribute("data-target", "2");
});

test("the first paragraph enables comment and replay without replacing an unfinished import", async ({ page }) => {
  for (const number of [3, 28]) {
    const { frame, go, click } = await openReview(page, "empty", "Uspjelo je 12 biljaka.");
    await go(number);
    await click("ev-add-table");
    const input = frame.locator("#ev-raw");
    await input.fill("Skupina;Broj\nA;12");
    await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
    await expect(frame.locator("#ev-paragraph")).toBeVisible();
    await expect(input).toBeFocused();
    await frame.locator("[data-sys=teacher]").click();
    await expect(frame.locator("[data-sys=comment]")).toBeVisible();
    const action = number === 3 ? "comment" : "replay";
    await frame.locator(`[data-sys=${action}]`).click();
    await expect(page.locator("body")).toHaveAttribute("data-action", "studio-" + action);
    await expect(page.locator("body")).toHaveAttribute("data-target", "2");
    await expect(input).toHaveValue("Skupina;Broj\nA;12");
    await expect(page.locator("body")).not.toHaveAttribute("data-notes", /A;12/);
  }
});

test("transfer accepts the first paragraph while keeping the imported preview and reporting invalid files", async ({ page }) => {
  const { frame, go } = await openReview(page, "empty");
  await go(7);
  const local = frame.locator("#d-packet");
  const download = frame.locator("[data-do=packet]");
  const preview = frame.locator("[data-do=preview]");
  const toast = frame.locator(".d-toast");
  await expect(download).toBeDisabled();
  await local.setInputFiles({
    name: "Kopija.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      format: "ductura.continue.1", title: "Lokalna kopija", selected: "2", offset: 0,
      chapters: [{ title: "Uvod", blocks: [{ id: "2", text: "Zaseban uvezeni tekst." }] }],
    })),
  });
  await expect(toast).toHaveText("Datoteka je spremna za pregled.");
  await expect(preview).toBeVisible();
  await local.focus();
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(download).toBeEnabled();
  await expect(local).toBeFocused();
  await expect(frame.locator(".d-paper")).toContainText("Uvjeti rasta utječu na prinos.");
  await expect(frame.locator(".d-box")).toContainText("Zaseban uvezeni tekst.");
  const [file] = await Promise.all([page.waitForEvent("download"), download.click()]);
  const { readFile } = await import("node:fs/promises");
  const packet = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(packet.chapters[0].blocks[0].text).toBe("Uvjeti rasta utječu na prinos.");
  await local.setInputFiles({ name: "Prazno.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await expect(toast).toHaveText("Odaberi ispravnu datoteku iz Studija do 4 MB.");
  await expect(preview).toHaveCount(0);
  await expect(download).toBeEnabled();
  await expect(page.locator("body")).not.toHaveAttribute("data-ticket", /.+/);
});

test("voice notes keep keyboard focus and confirm only the matching private save", async ({ page }) => {
  const { frame, go } = await openReview(page);
  await go(16);
  const paragraph = frame.locator("#dcParagraph");
  await paragraph.focus();
  await paragraph.selectOption({ index: 1 });
  await expect(paragraph).toBeFocused();
  const field = frame.locator("#dcTranscript");
  await field.fill("Poveži drugi odlomak.");
  await frame.locator("[data-do=sendAudio]").press("Enter");
  await expect(field).toBeFocused();
  const host = page.locator("body");
  await expect(host).toHaveAttribute("data-notes", /Poveži drugi odlomak/);
  const ticket = Number(await host.getAttribute("data-ticket"));
  const toast = frame.locator(".d-toast");
  await expect(toast).toBeHidden();
  await page.evaluate(ticket => {
    window.dispatchEvent(new CustomEvent("test-save-status", { detail: { status: "saved", ticket } }));
  }, ticket);
  await expect(toast).toHaveText("Komentar je dodan uz odlomak.");
  const remove = frame.locator("[data-do=removeVoice]");
  await remove.press("Enter");
  await expect(remove).toHaveText("Potvrdi uklanjanje");
  await remove.press("Enter");
  await expect(field).toBeFocused();
  await expect(frame.locator(".dc-message")).toHaveCount(0);
  await expect(host).not.toHaveAttribute("data-notes", /Poveži drugi odlomak/);
});

test("keyboard users can keep navigating transfer and blind chapter selectors after a change", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  const { frame, go } = await openReview(page, 1, undefined, true);
  for (const [tool, selector] of [[7, "#d-send-start"], [13, "#as-ch"]] as const) {
    await go(tool);
    const field = frame.locator(selector);
    await field.focus();
    await page.keyboard.press("Home");
    const start = await field.inputValue();
    await page.keyboard.press("ArrowDown");
    await expect(field).not.toHaveValue(start);
    await expect(field).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(field).toHaveValue(start);
    await expect(field).toBeFocused();
  }
});

test("a private argument map reveals indirect dependencies on a cited source", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(1);
  for (const [index, type] of ["evidence", "claim"].entries()) {
    if (index === 0) await frame.locator(".rg-stage [data-do=rg-node]").click();
    else {
      await frame.locator("[data-sys=teacher]").click();
      await frame.locator("#d-teacher [data-do=rg-node]").click();
    }
    await expect(frame.locator("#rg-block")).toBeFocused();
    await frame.locator("#rg-block").selectOption({ index });
    await frame.locator("#rg-type").selectOption(type);
    await click("rg-save-node");
  }
  await click("rg-edge");
  await frame.locator("#rg-dir").selectOption("in");
  await click("rg-save-edge");
  await expect(frame.locator(".rg-node")).toHaveCount(2);
  await expect(frame.locator(".rg-paths > g")).toHaveCount(1);

  await go(33);
  await expect(frame.locator(".lit-board-bar")).toContainText("Izravni odlomci, 1 / Posredni, 1");
  await expect(frame.locator(".lit-lane").filter({ hasText: "Citat u radu" })).toBeVisible();
  await click("lit-mute");
  await expect(frame.locator(".lit-disclaimer")).toBeVisible();
  await click("lit-mute");
  await expect(frame.locator(".lit-disclaimer")).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-action", /.+/);
});

test("private paragraph and hypothesis marks work from a narrow teacher view", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  const { frame, click, go } = await openReview(page);
  await go(10);
  const marker = frame.getByRole("button", { name: "Označi odlomak 2", exact: true });
  await marker.press("Enter");
  await expect(frame.locator("#rg-block")).toBeFocused();
  await expect(frame.locator("#rg-block")).toHaveValue(await marker.getAttribute("data-id") as string);
  await frame.locator("#rg-caption").fill("Uzgoj");
  await click("rg-save-tag");
  await expect(frame.getByRole("button", { name: "Još oznaka za odlomak 2" })).toBeVisible();
  await frame.locator("[data-sys=teacher]").click();
  await frame.locator("#d-teacher [data-do=rg-new-tag]").click();
  await expect(frame.locator("#rg-block")).toBeFocused();
  await click("rg-cancel");
  await go(24);
  await frame.locator("[data-sys=teacher]").click();
  await frame.locator("#d-teacher [data-do=rg-review-add]").click();
  await expect(frame.locator("#rg-block")).toBeFocused();
  const hypothesis = await frame.locator("#rg-block").inputValue();
  await click("rg-review-mark");
  await click("rg-review-compare");
  await expect(frame.locator("#rg-block")).toBeFocused();
  await frame.locator("#rg-block").selectOption({ index: 1 });
  await frame.locator("#rg-private").fill("Privatna usporedba");
  await click("rg-review-save");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Privatna usporedba/);
  await frame.locator("#rg-block").selectOption("");
  await frame.locator("#rg-private").fill("Nacrt usporedbe");
  await frame.locator("#rg-question").fill("Nacrt pitanja");
  for (let visit = 0; visit < 2; visit++) {
    await click("rg-review-map");
    const node = frame.getByRole("button", { name: /^Hipoteza · / });
    await expect(node).toHaveCount(1);
    await expect(node).toHaveAttribute("aria-pressed", "true");
    await frame.getByRole("button", { name: "Otvori hipotezu" }).click();
    await expect(frame.locator("#rg-block")).toHaveValue("");
    await expect(frame.locator("#rg-private")).toHaveValue("Nacrt usporedbe");
    await expect(frame.locator("#rg-question")).toHaveValue("Nacrt pitanja");
  }
  await click("rg-defense");
  await expect(frame.locator("#cc-anchor")).toHaveValue(hypothesis);
  await expect(frame.locator("#cc-question")).toHaveValue("");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Nacrt usporedbe|Nacrt pitanja/);
  await expect(page.locator("body")).not.toHaveAttribute("data-action", /.+/);
});

test("private imports and hypotheses return focus to the control that opened them", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const { frame, go } = await openReview(page);
  for (const n of [3, 28, 24]) {
    await go(n);
    const start = frame.locator(n === 24 ? ".d-content [data-do=rg-review-add]" : ".d-content [data-do=ev-add-table]");
    const cancel = frame.locator(n === 24 ? "[data-do=rg-review-cancel]" : "[data-do=ev-cancel]");
    await start.press("Enter");
    await expect(frame.locator(n === 24 ? "#rg-block" : "#ev-paragraph")).toBeFocused();
    await cancel.press("Space");
    await expect(start).toBeFocused();
    const menu = frame.locator("[data-sys=teacher]");
    await menu.press("Enter");
    await frame.locator(n === 24 ? "#d-teacher [data-do=rg-review-add]" : "#d-teacher [data-do=ev-new-table]").press("Enter");
    await cancel.press("Enter");
    await expect(menu).toBeFocused();
  }
});

test("checking a numeric claim on mobile changes only the private table and its live calculation", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  const { frame, click, go } = await openReview(page);
  await go(28);
  const menu = frame.locator("[data-sys=teacher]");
  await expect(frame.getByRole("button", { name: "Provjeri rad" })).toBeVisible();
  await menu.click();
  await expect(frame.locator("#d-teacher [data-do=ev-new-table]")).toBeVisible();
  await click("ev-new-table");
  await expect(frame.locator("#ev-paragraph")).toBeFocused();
  await expect(frame.getByText(/privatne bilješke uz ovaj rad/)).toBeVisible();
  await click("ev-cancel");
  await expect(menu).toBeFocused();
  await menu.press("Enter");
  await click("ev-new-table");
  await expect(frame.locator("[data-do=ev-example]")).toHaveCount(0);
  await click("ev-numbers");
  await expect(frame.locator("#ev-raw")).toHaveValue("Oznaka;Vrijednost\nBroj 1;12\nBroj 2;8\nBroj 3;10");
  await click("ev-confirm-table");
  await click("ev-cell");
  await click("ev-link");
  await expect(frame.getByText("Usklađeno", { exact: true })).toBeVisible();
  await click("ev-calculate");
  await frame.locator("#sc-op").selectOption("avg");
  await expect(frame.locator(".sc-answer")).toContainText("10,0");
  await expect(frame.locator(".sc-mark")).toHaveText("10");
  await click("sc-save");
  await click("sc-cell");
  await frame.locator("#ev-value").fill("14");
  await click("ev-set-value");
  await expect(frame.locator(".d-tag").filter({ hasText: "12 → 14" })).toBeVisible();
  await expect(frame.locator("[data-do=ev-sync]")).toHaveCount(0);
  await click("ev-calculate");
  await expect(frame.locator(".sc-answer")).toContainText("11,0");
  await expect(frame.locator(".sc-mark")).toHaveCount(0);
  await expect(frame.getByText("10,0 → 11,0", { exact: true })).toBeVisible();

  await click("sc-import");
  await frame.locator("#sc-name").fill("CSV A");
  await frame.locator("#sc-raw").fill("Uzorak;Broj\nA;5\nB;7");
  await click("sc-save-local");
  await click("sc-table");
  await expect(frame.locator("#ev-set option:checked")).toHaveText("CSV A");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /CSV A/);
  await expect(page.locator("body")).not.toHaveAttribute("data-action", /.+/);
});

test("private table imports survive navigation and open the chart's selected source", async ({ page }) => {
  const { frame, click, go } = await openReview(page, 1, "Za 5 dana izmjereno je 9007199254740993 jedinica.");
  const host = page.locator("body");
  const menu = frame.locator("[data-sys=teacher]");
  const tsv = "Uzorak\tBroj\tOpis\nA\t9007199254740993\t";
  await go(3);
  await menu.click();
  await click("ev-new-table");
  await frame.locator("#ev-name").fill("Mjerenja");
  await frame.locator("#ev-raw").fill(tsv);
  await go(28);
  await expect(frame.locator("#ev-name")).toHaveValue("Mjerenja");
  await expect(frame.locator("#ev-raw")).toHaveValue(tsv);
  await expect(frame.locator("#ev-preview td")).toHaveCount(3);
  await expect(host).not.toHaveAttribute("data-notes", /Mjerenja/);
  await click("ev-confirm-table");
  await click("ev-cell");
  await frame.locator("#ev-pid").selectOption({ index: 1 });
  await expect(frame.locator("#ev-token option:checked")).toContainText("9007199254740993,");
  await click("ev-link");
  await frame.locator("#ev-value").fill("9007199254740992");
  await click("ev-set-value");
  await expect(frame.locator(".d-tag").filter({ hasText: "9007199254740993 → 9007199254740992" })).toBeVisible();

  await click("ev-calculate");
  await click("sc-import");
  await frame.locator("#sc-name").fill("mjerenja");
  await frame.locator("#sc-raw").fill("Uzorak\tBroj\tOpis\nB\t8\t");
  await go(48);
  await expect(frame.locator("#sc-name")).toHaveValue("mjerenja");
  await click("sc-save-local");
  await expect(frame.locator(".d-toast")).toHaveText("Odaberi jedinstven naziv tablice.");
  await frame.locator("#sc-name").fill("Uzorci");
  await click("sc-save-local");
  await expect(frame.locator("#sc-set option:checked")).toHaveText("Uzorci");
  await frame.locator("#sc-set").selectOption({ label: "Mjerenja" });
  await menu.click();
  await click("sc-evidence");
  await expect(frame.locator("#ev-set option:checked")).toHaveText("Mjerenja");
  await click("ev-new-table");
  await expect(frame.locator("#ev-raw")).toHaveValue("");
  await frame.locator("#ev-name").fill("Odbačeno");
  await click("ev-cancel");
  await click("ev-new-table");
  await expect(frame.locator("#ev-name")).toHaveValue("");
  await expect(host).not.toHaveAttribute("data-notes", /Odbačeno/);
  await expect(host).not.toHaveAttribute("data-action", /.+/);
});

async function feed(page: Page, kind: string, body: string, replies: { role: string; body: string }[], submitted = false) {
  const topic = { number: 9, block: "2", kind, count: replies.length + 1, revision: 1, closed: false, body, replies };
  await page.evaluate(detail => {
    window.dispatchEvent(new CustomEvent("test-discussion", { detail }));
  }, { available: true, submitted, rounds: [], topics: [topic] });
}

test("the locked defence notice and menu action fit with enlarged text", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { frame, go } = await openReview(page);
  await go(55);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("test-discussion", {
    detail: { available: true, submitted: true, topics: [], rounds: [] },
  })));
  const action = frame.getByRole("button", { name: "Prenesi pitanje u komentar" });
  const trigger = frame.locator("[data-sys=teacher]");
  for (const size of [16, 22]) {
    await frame.locator("html").evaluate((root, px) => { root.style.fontSize = px + "px"; }, size);
    for (const item of [frame.locator(".cm-locked"), action]) {
      if (item === action) {
        await trigger.click();
        await expect(action).toHaveAccessibleDescription(/Predani rad je zaključan/);
      }
      await expect(item).toBeVisible();
      await expect.poll(() => item.evaluate(async el => {
        await document.fonts.ready;
        const rect = el.getBoundingClientRect();
        return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth;
      })).toBe(true);
    }
    await action.press("Escape");
    await expect(trigger).toBeFocused();
  }
});

test("a private rating opens the student example separately and keeps the real round available", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  const host = page.locator("body");
  await go(23);
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("test-discussion", {
    detail: { available: true, submitted: true, topics: [], rounds: [] },
  })));
  await page.setViewportSize({ width: 1100, height: 800 });
  const note = frame.locator("#as-rating-info");
  const height = await note.evaluate(async el => {
    await document.fonts.ready;
    return el.getBoundingClientRect().height;
  });
  await frame.locator('[name=as-rating][value=met]').check();
  await expect(frame.locator(".as-rating-privacy")).toBeVisible();
  await expect(frame.locator(".as-rating-privacy")).toContainText("Privatna procjena");
  await expect.poll(() => note.evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  await frame.locator("#as-explain").fill("Bilješka prvog kruga");
  await click("as-submit");
  await expect(frame.getByText(/Za odgovor studenta vrati rad na doradu/)).toHaveCount(1);
  const preview = frame.getByRole("button", { name: "Isprobaj kao student" });
  await expect(preview).toHaveAttribute("aria-haspopup", "dialog");
  await preview.click();
  await expect(host).toHaveAttribute("data-action", "studio-example");
  await expect(frame.locator("[data-do=as-edit]")).toHaveCount(0);
  await expect(frame.locator(".as-lock [data-do=as-round]")).toHaveCount(0);
  const nextRound = frame.locator("#d-teacher [data-do=as-round]");
  await expect(nextRound).toBeHidden();
  await frame.locator("[data-sys=teacher]").click();
  await expect(nextRound).toBeVisible();
  await expect(frame.locator(".as-lock")).toContainText("Nakon prve potvrde kriterij i poveznice ostaju zaključani do sljedećeg kruga.");
  for (const width of [1440, 400, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => nextRound.evaluate(el => {
      const button = el.getBoundingClientRect();
      const card = el.closest(".d-card")!.getBoundingClientRect();
      return button.height >= 44 && button.bottom <= card.bottom &&
        button.left >= card.left && button.right <= card.right;
    }), { message: `Next round touch target at ${width}px` }).toBe(true);
  }
  await nextRound.press("Enter");
  await expect(frame.locator("#d-teacher")).toBeHidden();
  await expect(nextRound).toHaveCount(0);
  await expect(frame.locator("[name=as-rating]").first()).toBeFocused();
  await expect(frame.locator("[data-do=as-edit]")).toBeVisible();
  await expect(frame.locator("#as-explain")).toHaveValue("");
  await frame.getByText("Prethodne procjene", { exact: false }).click();
  await expect(frame.locator(".as-compare")).toContainText("Bilješka prvog kruga");
});

test("a comparison uses a student reply, shares only a chosen level and follows corrections", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  const host = page.locator("body");
  await go(23);
  await frame.locator('[name=as-rating][value=met]').check();
  await frame.locator("#as-explain").fill("Samo za mentora");
  await click("as-submit");
  await expect(host).not.toHaveAttribute("data-action", /.+/);
  await click("as-discussion-invite");
  await expect(host).toHaveAttribute("data-action", "studio-comment");
  const invitation = (await host.getAttribute("data-preview"))!;
  expect(invitation).toMatch(/^Kriteriji i procjene\nKriterij: Metoda i uzorak\nKrug: 1\nInačica rada: V1\n/);
  expect(invitation).not.toContain("Samo za mentora");
  expect(invitation).not.toContain("Ispunjeno");
  const fake = { role: "teacher", body: "Samoprocjena: Djelomično" };
  await feed(page, "rubric", invitation, [fake]);
  await expect(frame.locator("[data-as-topic]")).toBeVisible();
  await expect(frame.locator(".as-compare")).toHaveCount(0);
  const student = { role: "student", body: "Samoprocjena: Dopuniti\n\nTreba dopuniti uzorak." };
  await feed(page, "rubric", invitation, [fake, student]);
  const comparison = frame.locator(".as-compare");
  await expect(comparison.locator("h3")).toHaveText(["Dopuniti", "Ispunjeno"]);
  await expect(comparison).toContainText("Treba dopuniti uzorak.");
  await expect(host).not.toHaveAttribute("data-notes", /Treba dopuniti uzorak/);
  await click("as-discussion-level");
  await expect(host).toHaveAttribute("data-action", "studio-defence-preview");
  await expect(host).toHaveAttribute("data-preview", "Procjena mentora: Ispunjeno");
  await feed(page, "rubric", invitation, [fake]);
  await expect(comparison).toHaveCount(0);
  await expect(frame.locator("[data-do=as-discussion-level]")).toHaveCount(0);
});

test("sharing one example needs a preview, with replies disabled after submission", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  const { frame, click, go } = await openReview(page);
  const host = page.locator("body");
  await go(19);
  await click("as-std-use");
  await click("as-discussion-share");
  const example = frame.locator("#as-example-message");
  await expect(example).toHaveValue(/Dobro ograničen zaključak/);
  await expect(host).not.toHaveAttribute("data-action", /.+/);
  await example.fill("Samo jedan primjer.");
  await click("as-discussion-example");
  const body = "Mjerila i primjeri\nInačica rada: V1\nSamo jedan primjer.";
  await expect(host).toHaveAttribute("data-action", "studio-comment");
  await expect(host).toHaveAttribute("data-preview", body);
  const replies = [{ role: "student", body: "Vidim razliku." }];
  await feed(page, "standards", body, replies);
  await expect(frame.getByText("Vidim razliku.")).toBeVisible();
  await frame.locator("[data-as-topic]").fill("Usporedi još jedan uzorak.");
  await click("as-discussion-answer");
  await expect(host).toHaveAttribute("data-action", "studio-defence-preview");
  await expect(host).toHaveAttribute("data-preview", "Usporedi još jedan uzorak.");
  await feed(page, "standards", body, replies, true);
  await expect(frame.locator("[data-do=as-discussion-share]")).toHaveCount(0);
  await expect(frame.locator("[data-as-topic]")).toHaveCount(0);
});

test("only the current confirmed save announces the criterion", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  const host = page.locator("body");
  const toast = frame.locator(".d-toast");
  async function report(status: string, ticket: number) {
    await page.evaluate(detail => {
      window.dispatchEvent(new CustomEvent("test-save-status", { detail }));
    }, { status, ticket });
  }
  await go(11);
  await click("as-new");
  await frame.locator("#as-title").fill("Jasnoća");
  await frame.locator("#as-desc").fill("Navedi opseg i ograničenja.");
  await click("as-save-criterion");
  await expect(host).toHaveAttribute("data-notes", /Jasnoća/);
  const ticket = Number(await host.getAttribute("data-ticket"));
  expect(ticket).toBeGreaterThan(0);
  await expect(toast).toBeHidden();
  await report("saved", ticket - 1);
  await report("saving", ticket);
  await expect(frame.locator("[data-sync]")).toHaveText("Spremam…");
  await expect(toast).toBeHidden();
  await report("saved", ticket);
  await expect(toast).toHaveText("Kriterij je spremljen.");
  await expect(toast).toBeVisible();
});

test("opening sentence focus keeps the shelf selection for the next tool", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(36);
  const shelf = frame.locator("#df-active");
  await shelf.selectOption({ index: 1 });
  const selected = await shelf.inputValue();
  await go(49);
  const focused = frame.locator("#wrParagraph");
  await expect(focused).not.toHaveValue(selected);
  await frame.locator("[data-sys=teacher]").click();
  await frame.locator("[data-sys=comment]").click();
  await expect(page.locator("body")).toHaveAttribute("data-target", "2");
  await go(60);
  await click("add");
  await expect(frame.locator("#wt-linked")).toHaveValue(selected);
  await click("cancel");
  await go(49);
  await focused.selectOption({ index: 1 });
  await focused.selectOption({ index: 0 });
  const explicit = await focused.inputValue();
  await go(60);
  await click("add");
  await expect(frame.locator("#wt-linked")).toHaveValue(explicit);
});

test("passport actions fit on one row on narrow phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const { frame, click, go } = await openReview(page);
  await go(60);
  await click("add");
  const buttons = frame.locator(".wt-stage .d-row > button, .wt-stage .d-row > .wt-actions > summary");
  await expect(buttons).toHaveCount(3);
  expect(await buttons.evaluateAll(controls => controls.map(button => button.getAttribute("data-do"))))
    .toEqual(["publish", "cancel", null]);
  const menu = frame.locator(".wt-stage .wt-actions > summary");
  const comment = frame.locator(".wt-stage [data-do=prepare-entry]");
  await expect(menu).toBeVisible();
  await expect(comment).toBeHidden();
  for (const width of [320, 360, 370, 371, 375, 390, 391, 395, 399, 400]) {
    await page.setViewportSize({ width, height: 720 });
    await expect.poll(() => buttons.evaluateAll(async elements => {
      await document.fonts.ready;
      elements[0]!.scrollIntoView({ block: "center" });
      const top = elements[0]?.getBoundingClientRect().top;
      return elements.length === 3 && elements.every(el => {
        const rect = el.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        return rect.top === top && rect.width >= 44 && rect.height === 43 &&
          [-22, 0, 22].every(offset => el.contains(document.elementFromPoint(x, y + offset))) &&
          el.scrollWidth <= el.clientWidth;
      });
    }), { message: `Passport layout at ${width}px` }).toBe(true);
  }
  await menu.press("Enter");
  await expect(comment).toBeVisible();
  await menu.press("Enter");
  await expect(comment).toBeHidden();
});

test("the signature notice keeps the blind feedback field in place on a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const { frame, go } = await openReview(page);
  await go(13);
  const field = frame.locator("#as-blind-note");
  await field.scrollIntoViewIfNeeded();
  const top = await field.evaluate(async el => {
    await document.fonts.ready;
    return (el as HTMLTextAreaElement).offsetTop;
  });
  await field.focus();
  const signature = frame.locator("#as-comment-info");
  await expect(signature).toBeVisible();
  const heading = frame.locator(".as-blind-start h3");
  const [label, badge] = await Promise.all([heading.boundingBox(), signature.boundingBox()]);
  if (!label || !badge) throw new Error("Missing blind feedback header");
  expect(label.x + label.width).toBeLessThan(badge.x);
  expect(Math.abs(label.y + label.height / 2 - badge.y - badge.height / 2)).toBeLessThan(1);
  expect(await field.evaluate(el => (el as HTMLTextAreaElement).offsetTop)).toBe(top);
});

test("a blind draft stays private until a signed comment preview is requested for its original paragraph", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  const host = page.locator("body");
  await go(13);
  const field = frame.locator("#as-blind-note");
  const form = frame.locator("aside").filter({ has: field });
  await expect(frame.getByText("Odaberi odlomak i napiši privatni nacrt.")).toBeVisible();
  const height = await form.evaluate(async el => {
    await document.fonts.ready;
    return el.getBoundingClientRect().height;
  });
  await field.focus();
  await expect(field).toHaveAccessibleDescription(/Komentar ima tvoje ime/);
  await expect(frame.locator("#as-comment-info")).toBeVisible();
  await field.fill("Provjeri prvi odlomak.");
  await field.blur();
  await expect(frame.locator("#as-comment-info")).toBeVisible();
  await expect(frame.locator("#as-comment-info")).toContainText("ima tvoje ime");
  await expect(form.getByText("Bez potpisa")).toBeHidden();
  expect(await form.evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  await click("as-blind-draft");
  await expect(frame.locator('[data-do="as-blind-publish"]')).toHaveAccessibleDescription(/Komentar ima tvoje ime/);
  expect(await form.evaluate(el => el.getBoundingClientRect().height)).toBe(height);
  await frame.locator("[data-do=as-blind-pick]").nth(1).click();
  await expect(host).not.toHaveAttribute("data-action", /.+/);
  await expect(frame.locator("#as-comment-info")).toBeVisible();
  await click("as-blind-publish");
  await expect(host).toHaveAttribute("data-action", "studio-comment");
  await expect(host).toHaveAttribute("data-target", "2");
  await expect(host).toHaveAttribute("data-preview", "Provjeri prvi odlomak.");
});

test("blind review targets its own paragraph without changing the next tool's selection", async ({ page }) => {
  const { frame, go } = await openReview(page);
  await go(14);
  const anchor = frame.locator("#cc-anchor");
  const original = await anchor.inputValue();
  await go(13);
  await frame.locator("[data-do=as-blind-pick]").nth(1).click();
  await frame.locator("[data-sys=teacher]").click();
  await frame.locator("[data-sys=comment]").click();
  await expect(page.locator("body")).toHaveAttribute("data-target", "3");
  await go(14);
  await expect(anchor).toHaveValue(original);
});

test("assessments and examples stay in their edition even when the editor revision matches", async ({ page }) => {
  const draft = await openReview(page, 0);
  await draft.go(23);
  await draft.click("as-discussion-invite");
  const host = page.locator("body");
  await expect(host).toHaveAttribute("data-preview", /Inačica rada: Radni nacrt/);
  const invitation = (await host.getAttribute("data-preview"))!;
  const legacy = invitation.replace("Inačica rada: Radni nacrt\n", "");
  const reply = [{ role: "student", body: "Samoprocjena: Dopuniti\n\nOdgovor iz nacrta." }];
  await feed(page, "rubric", legacy, reply);
  await expect(draft.frame.locator("[data-do=as-edit]")).toHaveCount(0);
  await expect(draft.frame.locator(".as-nav").first()).toContainText("Samoprocjena primljena");

  const { frame, go, click } = await openReview(page, 2);
  await go(23);
  const topics = [legacy, invitation, invitation.replace("Radni nacrt", "V1")].flatMap((body, i) => {
    const topic = { block: "2", count: 2, revision: 2, closed: false, replies: reply };
    const label = ["", "Inačica rada: Radni nacrt\n", "Inačica rada: V1\n"][i];
    return [
      { ...topic, number: 2 * i + 1, kind: "rubric", body },
      { ...topic, number: 2 * i + 2, kind: "standards", body: "Mjerila i primjeri\n" + label + "Stari primjer." },
    ];
  });
  await page.evaluate(detail => {
    window.dispatchEvent(new CustomEvent("test-discussion", { detail }));
  }, { available: true, submitted: true, topics, rounds: [] });
  await expect(frame.locator("[data-do=as-discussion-invite]")).toHaveCount(0);
  await frame.locator("[data-sys=teacher]").click();
  await click("as-assessment-info");
  await expect(frame.locator("#as-info")).toContainText("Rad je predan");
  await click("as-close-info");
  await expect(frame.locator("#as-info")).toHaveCount(0);
  await expect(frame.locator("[data-do=as-edit]")).toBeVisible();
  await frame.locator('[name=as-rating][value=met]').check();
  await click("as-submit");
  await expect(frame.getByText("Privatna procjena. Za odgovor studenta vrati rad na doradu.")).toBeVisible();
  await expect(frame.locator(".as-compare")).toHaveCount(0);
  await expect(frame.locator(".d-content")).not.toContainText("Odgovor iz nacrta.");
  await go(19);
  await expect(frame.locator(".d-content")).not.toContainText("Stari primjer.");
  await feed(page, "standards", "Mjerila i primjeri\nInačica rada: V2\nNovi primjer.", [], true);
  await expect(frame.locator(".d-content")).toContainText("Novi primjer.");
});

test("a separate analytical copy keeps its own trace, chart selection and saved inputs", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(3);
  await frame.locator("[data-sys=teacher]").click();
  await click("ev-new-table");
  await frame.locator("#ev-name").fill("Prvi skup");
  await frame.locator("#ev-raw").fill("Naziv;Broj\nA;12\nB;8");
  await click("ev-confirm-table");
  await click("ev-cell");
  await click("ev-link");
  await click("ev-calculate");
  await expect(frame.locator("#sc-pid option:checked")).toContainText("Na uzorku 12 i 8 biljaka");
  await click("sc-import");
  await frame.locator("#sc-name").fill("Ispitanici");
  await frame.locator("#sc-raw").fill("Skupina;Ukupno;Odaziv\nA;40;22\nB;32;12");
  await click("sc-save-local");
  await expect(frame.locator("#sc-pid")).toHaveValue("");
  await frame.locator("#sc-set").selectOption({ label: "Prvi skup" });
  await expect(frame.locator("#sc-pid option:checked")).toContainText("Na uzorku 12 i 8 biljaka");
  await frame.locator("#sc-set").selectOption({ label: "Ispitanici" });
  await expect(frame.locator("#sc-pid")).toHaveValue("");
  await expect(frame.locator(".sc-answer")).toContainText("17,5");
  await click("sc-save");
  await click("sc-trial");
  await click("sc-begin");
  await expect(frame.locator("[data-do=sc-jump]")).toHaveCount(0);
  for (const [i, input] of ["22", "40", "12", "32"].entries()) {
    await frame.locator("#sc-in" + i).fill(input);
  }
  await click("sc-verify-input");
  await frame.locator("#sc-answer").fill("17.5");
  await click("sc-verify");
  await expect(frame.getByRole("heading", { name: "Rezultati se podudaraju" })).toBeVisible();

  await go(48);
  const sort = frame.locator("#sc-sort");
  await sort.focus();
  await sort.selectOption("up");
  await expect(sort).toBeFocused();
  await sort.selectOption("start");
  await frame.locator("[data-do=sc-style]").press("Enter");
  await expect(frame.locator("[data-do=sc-style]")).toBeFocused();
  await frame.locator(".sc-bar").nth(1).press("Enter");
  await expect(frame.locator(".sc-bar").nth(1)).toBeFocused();
  await frame.locator("[data-do=sc-cell]").first().press("Enter");
  await expect(frame.locator(".sc-hi")).toHaveText("12");
  await expect(frame.locator(".sc-edit-cell")).toBeFocused();
  if (await page.evaluate(() => matchMedia("(pointer:coarse)").matches)) {
    expect((await frame.locator(".sc-edit-cell").boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await click("sc-cancel");
  await frame.locator("[data-do=sc-style]").press("Enter");
  await click("sc-style");
  await frame.locator(".sc-bar").nth(1).click();
  await click("sc-cell");
  await expect(frame.locator(".sc-hi")).toHaveText("12");
  await click("sc-cancel");
  await expect(frame.locator(".sc-bar[aria-pressed=true] .sc-dot")).toBeVisible();
  await expect(frame.locator(".sc-bar[aria-pressed=true]")).toContainText("37,50 %");
  await click("sc-cell");
  await frame.getByRole("button", { name: "Uredi ćeliju C3 · 12" }).click();
  await expect(frame.locator("#ev-value")).toHaveValue("12");
  await frame.locator("#ev-value").fill("16");
  await click("ev-set-value");
  await click("ev-calculate");
  await expect(frame.getByText("17,5 p. b. → 5,0 p. b.", { exact: true })).toBeVisible();
  await expect(frame.locator("#sc-pid")).toHaveValue("");
  await frame.locator("#sc-pid").selectOption({ index: 1 });
  await expect(frame.locator(".d-quote")).toContainText("Na uzorku 12 i 8 biljaka");
  await click("sc-cell");
  await click("sc-remove");
  await expect(frame.locator("#ev-set option:checked")).toHaveText("Ispitanici");
  await expect(frame.locator("[data-do=ev-delete]")).toBeVisible();
  await click("ev-cancel");
  await expect(frame.locator("#ev-set option")).toHaveCount(2);
  await expect(page.locator("body")).not.toHaveAttribute("data-action", /.+/);
});

test("teacher research drafts survive tool changes and clear on cancel or save", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(46);
  await click("sc-add");
  const decision = frame.locator("#sc-decision");
  await decision.fill("Privatni plan");
  await frame.locator("#sc-kind").selectOption("Uzorak");
  await go(34);
  await click("sc-import");
  await click("sc-cancel");
  await go(47);
  await click("sc-calculate");
  await go(43);
  await click("lit-row-add");
  const title = frame.locator("#lit-title");
  await title.fill("Izvor za usporedbu");
  await go(46);
  await expect(decision).toHaveValue("Privatni plan");
  await expect(frame.locator("#sc-kind")).toHaveValue("Uzorak");
  await go(43);
  await expect(title).toHaveValue("Izvor za usporedbu");
  await click("lit-row-save");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Privatni plan/);
  await click("lit-row-add");
  await expect(title).toHaveValue("");
  await click("lit-row-cancel");
  await go(44);
  await click("lit-rel-add");
  const reason = frame.locator("#lit-reason");
  await reason.fill("Ista metoda");
  await go(45);
  const quote = frame.locator("#lit-quote");
  await quote.fill("Citat iz izvora");
  await go(44);
  await expect(reason).toHaveValue("Ista metoda");
  await click("lit-rel-stop");
  await click("lit-rel-add");
  await expect(reason).toHaveValue("");
  await go(45);
  await expect(quote).toHaveValue("Citat iz izvora");
  await click("lit-cite-save");
  const comment = frame.locator("#lit-comment");
  await comment.fill("Privatna procjena prvog izvora");
  await frame.locator("#lit-status").selectOption("qualify");
  await click("lit-cite-add");
  await expect(quote).toHaveValue("");
  await quote.fill("Još jedan citat");
  await click("lit-cite-save");
  await expect(comment).toHaveValue("");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Privatna procjena prvog izvora/);
  await frame.locator("#lit-excerpt").selectOption({ index: 1 });
  await expect(comment).toHaveValue("Privatna procjena prvog izvora");
  await expect(frame.locator("#lit-status")).toHaveValue("qualify");
  await click("lit-review-cite");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Privatna procjena prvog izvora/);
  await go(46);
  await click("sc-cancel");
  await click("sc-add");
  await expect(decision).toHaveValue("");
});

test("choosing another source pair never applies the previous pair's draft", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(43);
  for (const title of ["Prvi izvor", "Drugi izvor"]) {
    await click("lit-row-add");
    await frame.locator("#lit-title").fill(title);
    await click("lit-row-save");
  }
  await go(44);
  await click("lit-rel-add");
  const reason = frame.locator("#lit-reason");
  await reason.fill("Samo za prvi par");
  await go(43);
  const rows = frame.locator("[data-lit-row]");
  await rows.nth(1).check();
  await rows.nth(2).check();
  await click("lit-row-pair");
  await expect(reason).toHaveValue("");
  await expect(frame.locator("#lit-first option:checked")).toContainText("Prvi izvor");
});

test("an explicit citation link cannot receive a draft from a different paragraph", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(33);
  await click("lit-citation");
  const quote = frame.locator("#lit-quote");
  const anchor = frame.locator("#lit-cite-anchor");
  await quote.fill("Samo za prvi odlomak");
  const original = await anchor.inputValue();
  await go(33);
  await click("lit-link-add");
  await frame.locator("#lit-anchor").selectOption({ index: 1 });
  await click("lit-link-save");
  await click("lit-citation");
  await expect(anchor).not.toHaveValue(original);
  await expect(quote).toHaveValue("");
});

test("an explicit matrix pair wins over a manually changed second source", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(43);
  for (const title of ["Izvor B", "Izvor A"]) {
    await click("lit-row-add");
    await frame.locator("#lit-title").fill(title);
    await click("lit-row-save");
  }
  await go(44);
  await click("lit-rel-add");
  const second = frame.locator("#lit-second");
  const original = await second.inputValue();
  await second.selectOption({ index: 2 });
  const reason = frame.locator("#lit-reason");
  await reason.fill("Samo za A i C");
  await go(43);
  const rows = frame.locator("[data-lit-row]");
  await rows.nth(0).check();
  await rows.nth(1).check();
  await click("lit-row-pair");
  await expect(second).toHaveValue(original);
  await expect(reason).toHaveValue("");
});

test("a direct link to the manually selected citation source keeps the draft", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  await go(43);
  await click("lit-row-add");
  await frame.locator("#lit-title").fill("Dodatni izvor");
  await click("lit-row-save");
  await go(45);
  const source = frame.locator("#lit-cite-ref");
  const [selected] = await source.selectOption({ index: 1 });
  await frame.locator("#lit-cite-anchor").selectOption({ index: 1 });
  const quote = frame.locator("#lit-quote");
  await quote.fill("Navod iz odabranog izvora");
  await go(33);
  await frame.locator("#lit-source").selectOption(selected!);
  await click("lit-citation");
  await expect(source).toHaveValue(selected!);
  await expect(quote).toHaveValue("Navod iz odabranog izvora");
});

test("browsing example standards keeps untouched sample sets out of private notes", async ({ page }) => {
  const { frame, click, go } = await openReview(page);
  const host = page.locator("body");
  await go(19);
  await expect(frame.locator("#as-set option")).toHaveCount(2);
  await go(13);
  await frame.locator("#as-blind-note").fill("Privatni osvrt na biljke.");
  await click("as-blind-draft");
  await expect(host).toHaveAttribute("data-notes", /Privatni osvrt na biljke/);
  await expect(host).not.toHaveAttribute("data-notes", /sample1|sample2/);
  await go(19);
  await frame.locator('[data-do=as-std-form][data-id=new]').click();
  await frame.locator("#as-set-title").fill("Rast biljaka");
  await frame.locator("#as-set-course").fill("Botanika");
  await frame.locator("#as-set-kind").fill("Izvještaj");
  await click("as-std-save");
  await expect(host).toHaveAttribute("data-notes", /Rast biljaka/);
  await expect(host).not.toHaveAttribute("data-notes", /sample1|sample2/);
  await frame.locator("#as-set").selectOption("sample2");
  await frame.locator('[data-do=as-std-form][data-id=criterion]').click();
  await frame.locator("#as-std-name").fill("Mjerenje");
  await frame.locator("#as-std-description").fill("Provjeri mjeru.");
  await click("as-std-save");
  await expect(host).toHaveAttribute("data-notes", /Provjeri mjeru/);
  await expect(host).toHaveAttribute("data-notes", /sample2/);
  await expect(host).not.toHaveAttribute("data-notes", /sample1/);
  await expect(frame.locator("#as-set option")).toHaveCount(3);
  await expect(host).not.toHaveAttribute("data-action", /.+/);
});

test("teacher lists rich manuscript items without turning them into comment passages", async ({ page }) => {
  const { frame, go, click } = await openReview(page, 1, "Prinos.", true);
  await go(9);
  const items = frame.locator(".src-item");
  await expect(items).toHaveCount(3);
  await frame.locator("#src-number").selectOption("chapter");
  await expect(items.locator("strong")).toHaveText(["Slika 1.1.", "Tablica 2.1.", "Jednadžba 2.1."]);
  await click("src-add");
  await expect(frame.locator("#src-anchor option")).toHaveCount(3);
  await click("src-stop");
  await click("src-edit");
  await frame.locator("#src-caption").fill("Privatni opis");
  await click("src-commit");
  await expect(items.first()).toContainText("Privatni opis");
  await click("src-edit");
  await click("src-reset");
  await expect(items.first()).toContainText("Presjek tla");
  await items.nth(1).getByTitle("Otvori u radu").click();
  await expect(page.locator("body")).toHaveAttribute("data-action", "studio-index-jump");
  await expect(page.locator("body")).toHaveAttribute("data-target", "a2");
});

test("the first paragraph enables practice and comments without replacing an unfinished consultation card", async ({ page }) => {
  const { frame, go } = await openReview(page, "empty");
  await go(29);
  const draft = frame.locator("#dcBody");
  const target = frame.locator("#dcTarget");
  await draft.fill("Još nije gotovo");
  await draft.press("Home");
  await draft.press("ArrowRight");
  await expect(frame.locator("[data-sys=rehearse]")).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(target.locator("option")).toHaveCount(2);
  await expect(target).toHaveValue("");
  await expect(draft).toBeFocused();
  await expect(draft).toHaveValue("Još nije gotovo");
  expect(await draft.evaluate(node => (node as HTMLTextAreaElement).selectionStart)).toBe(1);
  await frame.locator("[data-sys=teacher]").click();
  await expect(frame.locator("[data-sys=rehearse]")).toBeVisible();
  await frame.locator("[data-sys=comment]").click();
  await expect(page.locator("body")).toHaveAttribute("data-target", "2");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("the first paragraph updates the chapter filter without moving keyboard focus or saving", async ({ page }) => {
  const { frame, go } = await openReview(page, "empty");
  await go(10);
  const filter = frame.locator("#rg-chapter");
  await filter.focus();
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(frame.locator(".su-rad")).toContainText("Novi naslov");
  await expect(filter.locator("option")).toHaveCount(2);
  await expect(filter).toBeFocused();
  await filter.selectOption({ label: "Uvod" });
  await expect(frame.locator(".rg-entry")).toContainText("Uvjeti rasta");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /.+/);
});

test("a private readiness note survives the first available preparation target", async ({ page }) => {
  const { frame, go } = await openReview(page, "empty");
  await go(20);
  const note = frame.locator("#cc-read-note");
  await note.fill("Čuvaj napomenu");
  await note.press("ArrowLeft");
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(frame.locator("#cc-anchor option")).toHaveCount(1);
  await expect(note).toBeFocused();
  await expect(note).toHaveValue("Čuvaj napomenu");
  expect(await note.evaluate(node => (node as HTMLTextAreaElement).selectionStart)).toBe(13);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /.+/);
});

test("the consistency check reads the introduction as soon as the first text arrives", async ({ page }) => {
  const { frame, go } = await openReview(page, "empty", "Cilj je povećati prinos za 110 %.");
  await go(27);
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(frame.locator(".ev-part .d-quote")).toContainText("Cilj je povećati prinos");
  await expect(frame.locator(".d-content")).toContainText("izvan uobičajenog raspona");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /.+/);
});

test("preparation waits for the teacher menu and keeps the private note when dismissed", async ({ page }) => {
  const { frame, go } = await openReview(page, "empty");
  await go(20);
  const menu = frame.locator("[data-sys=teacher]");
  await frame.locator("#cc-read-note").fill("Ne šalji studentu");
  await menu.click();
  await page.evaluate(() => window.dispatchEvent(new Event("test-first-text")));
  await expect(frame.locator(".d-toast")).toHaveText("Stigao je prvi odlomak rada.");
  await expect(frame.locator("#d-teacher")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(frame.locator("#cc-read-note")).toHaveValue("Ne šalji studentu");
  await expect(frame.locator("#cc-anchor option")).toHaveCount(1);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /.+/);
});

test("blind review keeps typed feedback on its passage through edits, moves and removal", async ({ page }) => {
  const { frame, go } = await openReview(page, 0, undefined, true);
  const host = page.locator("body");
  const field = frame.locator("#as-blind-note");
  const note = "Koji je izvor podatka?";
  const target = { id: "2", text: "Promijenjeni rezultati uzorka." };
  const other = { id: "3", text: "Neovisni rezultati." };
  const reopen = async (rows: typeof target[]) => {
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent("test-reopen-work", { detail })), rows);
    await expect(frame.getByRole("searchbox", { name: "Pretraži sve alate" })).toBeVisible();
    await go(13);
  };
  await go(13);
  await field.fill(note);
  await frame.locator("#as-ch").selectOption("1");
  await expect(field).toHaveValue("");
  await frame.locator("#as-ch").selectOption("0");
  await expect(field).toHaveValue(note);
  await reopen([other, target]);
  await frame.locator(".as-blind-line").last().click();
  await expect(field).toHaveValue(note);
  await expect(frame.locator("[data-do=as-blind-share]")).toBeHidden();
  await expect(host).not.toHaveAttribute("data-notes");
  await frame.locator("[data-do=as-blind-draft]").click();
  await expect(host).toHaveAttribute("data-notes", /Koji je izvor/);
  const saved = await host.getAttribute("data-notes");
  const entry = frame.locator(".as-entry");
  await expect(entry.locator(".as-changed")).toBeVisible();
  await reopen([other]);
  await expect(entry).toContainText("Uklonjen odlomak");
  await expect(entry.locator("button")).toHaveCount(0);
  await expect(field).toHaveValue("");
  await expect(host).toHaveAttribute("data-notes", saved!);
  await expect(host).not.toHaveAttribute("data-action", "studio-comment");
});

test("older blind feedback asks for review without claiming the paragraph changed", async ({ page }) => {
  const { frame, go } = await openReview(page, 0, undefined, false, {
    assessment: { id: "original", blind: { code: "R-1234", notes: [
      { id: "old", block: "p32", text: "Provjeri uzorak.", shared: false },
    ] } },
  });
  await go(13);
  const entry = frame.locator(".as-entry");
  const share = entry.locator("[data-do=as-blind-publish]");
  await expect(share).toBeHidden();
  await expect(entry.locator("summary")).toHaveText("Stariji osvrt. Provjeri sadašnji odlomak.");
  await entry.locator("summary").click();
  await expect(entry.locator(".d-quote")).toContainText("Na uzorku 12 i 8 biljaka");
  await expect(page.locator("body")).not.toHaveAttribute("data-action", "studio-comment");
  await share.click();
  await expect(page.locator("body")).toHaveAttribute("data-target", "2");
  await expect(page.locator("body")).toHaveAttribute("data-preview", "Provjeri uzorak.");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("defence readiness follows the saved paragraph through moves, revisions and removal", async ({ page }) => {
  const { frame, go, click } = await openReview(page, 0);
  const original = { id: "2", text: "Na uzorku 12 i 8 biljaka prosjek je 10." };
  const changed = { ...original, text: original.text + " Uzorak je proširen." };
  const other = { id: "3", text: "Drugi odlomak." };
  const reopen = async (rows: typeof original[], tool = 20) => {
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent("test-reopen-work", { detail })), rows);
    await expect(frame.getByRole("searchbox")).toBeVisible();
    await go(tool);
  };
  const question = "Kako je izračunat prosjek?";
  const confirm = frame.locator("[data-do=cc-ready-ok]");
  await go(21);
  await frame.locator("#cc-question").fill(question);
  await click("cc-save-q");
  await click("cc-new-ready");
  await frame.locator("#cc-comment").fill("Privatna odluka");
  await click("cc-ready-ok");
  await reopen([other, original]);
  await expect(frame.getByText("Sve su točke pripreme potvrđene.")).toBeVisible();
  await page.setViewportSize({ width: 400, height: 800 });
  await reopen([changed, other]);
  await expect(confirm).toHaveCount(0);
  await expect(frame.locator("[data-do=cc-ready-invite]")).toHaveCount(0);
  await expect(frame.getByText("Privatna odluka")).toBeVisible();
  await expect(frame.getByText("Sve su točke pripreme potvrđene.")).toHaveCount(0);
  await expect(frame.locator(".cc-fold").filter({ hasText: original.text }).first()).toContainText(changed.text);
  await reopen([changed, other], 21);
  await expect(frame.locator("[data-do=cc-new-ready]")).toHaveCount(0);
  await click("cc-ask");
  await frame.locator("#cc-anchor").selectOption("p32");
  await frame.locator("#cc-question").fill(question);
  await click("cc-save-q");
  await click("cc-new-ready");
  await expect(frame.locator(".cc-slice")).toHaveCount(2);
  await expect(frame.locator("#cc-comment")).toHaveValue("");
  await click("cc-ready-ok");
  await expect(frame.getByText("Sve su točke pripreme potvrđene.")).toBeVisible();
  await reopen([other]);
  await expect(confirm).toHaveCount(0);
  await expect(frame.getByText("Odlomak je uklonjen.")).toBeVisible();
});

test("readiness keeps private drafts separate across points and the whole work", async ({ page }) => {
  const { frame, go, click } = await openReview(page, 0);
  const focus = frame.locator("#cc-focus");
  const comment = frame.locator("#cc-comment");
  const note = frame.locator("#cc-read-note");
  await go(20);
  await focus.fill("Uzorak");
  await click("cc-ready-save");
  await click("cc-ready-add");
  await focus.fill("Prosjek");
  await click("cc-ready-save");
  await note.fill("Nacrt o radu");
  await comment.fill("Nacrt o prosjeku");
  await frame.locator('.cc-slice[title="Uzorak"]').click();
  await expect(comment).toHaveValue("");
  await comment.fill("Nacrt o uzorku");
  await click("cc-ready-add");
  await focus.fill("Nacrt nove točke");
  await frame.locator('.cc-slice[title="Prosjek"]').click();
  await expect(comment).toHaveValue("Nacrt o prosjeku");
  await frame.locator('.cc-slice[title="Uzorak"]').click();
  await expect(comment).toHaveValue("Nacrt o uzorku");
  await click("cc-ready-add");
  await expect(focus).toHaveValue("Nacrt nove točke");
  await expect(note).toHaveValue("Nacrt o radu");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Nacrt/);
  await expect(page.locator("body")).not.toHaveAttribute("data-action", "studio-comment");
});

test("keyboard focus follows readiness forms and both point selectors", async ({ page }) => {
  const { frame, go, click } = await openReview(page, 0);
  const add = frame.locator("[data-do=cc-ready-add]");
  const goal = frame.locator("#cc-focus");
  await go(20);
  await goal.fill("Uzorak");
  await click("cc-ready-save");
  await add.press("Enter");
  await expect(frame.locator("#cc-anchor")).toBeFocused();
  await frame.locator("[data-do=cc-ready-cancel]").press("Enter");
  await expect(add).toBeFocused();
  await add.press("Enter");
  await goal.fill("Prosjek");
  await frame.locator("[data-do=cc-ready-save]").press("Enter");
  await expect(frame.locator("#cc-comment")).toBeFocused();
  for (const point of [
    frame.locator('.cc-slice[title="Uzorak"]'),
    frame.locator(".cc-choice[data-do=cc-ready-item]").filter({ hasText: "Prosjek" }),
  ]) {
    await point.press("Enter");
    await expect(point).toHaveAttribute("aria-pressed", "true");
    await expect(point).toBeFocused();
  }
  const confirm = frame.locator("[data-do=cc-ready-ok]");
  await confirm.press("Enter");
  await expect(confirm).toBeFocused();
  await frame.locator("[data-do=cc-read-ok]").press("Enter");
  const decision = frame.locator("details").filter({ has: frame.locator("#cc-read-note") });
  await expect(decision.locator("summary")).toBeFocused();
  await expect(frame.locator("#cc-read-note")).toBeHidden();
});

test("mobile readiness brings the chosen point into view without focusing the comment", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  const { frame, go, click } = await openReview(page, 0);
  const goal = frame.locator("#cc-focus");
  await go(20);
  await goal.fill("Uzorak");
  await click("cc-ready-save");
  await click("cc-ready-add");
  await expect(frame.getByRole("heading", { name: "Nova točka pripreme" })).toBeInViewport();
  await goal.fill("Prosjek");
  await click("cc-ready-save");
  await frame.locator('.cc-slice[title="Uzorak"]').click();
  await expect(frame.getByRole("heading", { name: "Uzorak", exact: true })).toBeInViewport();
  await expect(frame.locator("#cc-comment")).not.toBeFocused();
});

test("mobile defence reveals the selected question and new form without opening the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  const { frame, go, click } = await openReview(page, 0);
  const question = frame.locator("#cc-question");
  await go(21);
  await question.fill("Kako je odabran uzorak?");
  await click("cc-save-q");
  await click("cc-ask");
  await expect(frame.getByRole("heading", { name: "Novo pitanje", exact: true })).toBeInViewport();
  await expect(frame.locator("#cc-anchor")).not.toBeFocused();
  await expect(question).not.toBeFocused();
  await question.fill("Kako je izračunat prosjek?");
  await click("cc-save-q");
  await frame.locator("[data-do=cc-question]").filter({ hasText: "Kako je odabran uzorak?" }).click();
  await expect(frame.getByRole("heading", { name: "Kako je odabran uzorak?", exact: true })).toBeInViewport();
  await expect(frame.locator("input:focus, textarea:focus, select:focus")).toHaveCount(0);
});

test.describe("mobile hints", () => {
  test.use({ hasTouch: true, viewport: { width: 400, height: 700 } });

  test("tapping add and select reveals the exercise without opening an input", async ({ page }) => {
    const { frame, go } = await openReview(page, 0);
    const question = "Kako je odabran uzorak?";
    const focused = frame.locator("input:focus, textarea:focus, select:focus");
    const bottom = () => frame.locator(".d-scroll").evaluate(el => { el.scrollTop = el.scrollHeight; });
    await go(14);
    await frame.locator("#cc-prompt").fill(question);
    await frame.locator("#cc-hint-1").fill("Provjeri broj biljaka.");
    await frame.locator("#cc-transfer").fill("Objasni uvjete rasta.");
    await frame.locator("[data-do=cc-hint-create]").tap();
    await bottom();
    await frame.locator("[data-do=cc-hint-add]").tap();
    await expect(frame.getByRole("heading", { name: "Nova vježba" })).toBeInViewport();
    await expect(focused).toHaveCount(0);
    await bottom();
    await frame.locator("[data-do=cc-hint-select]").tap();
    await expect(frame.getByRole("heading", { name: question })).toBeInViewport();
    await expect(focused).toHaveCount(0);
  });
});

test("mobile co-mentor navigation reveals the form and selected discussion without focusing inputs", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  const { frame, go, click } = await openReview(page, 0);
  await go(25);
  await frame.locator("#cc-partner").fill("Iva Primjer");
  await frame.locator("#cc-topic").fill("Odabir uzorka");
  await frame.locator("#cc-lead").fill("Obrazloži veličinu uzorka.");
  await click("cc-pair-create");
  await click("cc-pair-add");
  await expect(frame.getByRole("heading", { name: "Uključi komentora" })).toBeInViewport();
  await expect(frame.locator("#cc-anchor")).not.toBeFocused();
  await click("cc-pair");
  await expect(frame.getByRole("heading", { name: "Odabir uzorka", exact: true })).toBeInViewport();
  await expect(frame.locator("#cc-view")).not.toBeFocused();
});

test("Enter keeps focus through adding, cancelling and selecting practice items", async ({ page }) => {
  const { frame, go, click } = await openReview(page, 0);
  const control = (key: string) => frame.locator(`[data-do="cc-${key}"]`);
  for (const [tool, fields, create, add, cancel, select] of [
    [21, { question: "Kako je odabran uzorak?" }, "save-q", "ask", "cancel-q", "question"],
    [14, { prompt: "Koji uzorak?", "hint-1": "Prebroji biljke.", transfer: "Usporedi uvjete." }, "hint-create", "hint-add", "hint-cancel", "hint-select"],
    [25, { partner: "Iva Primjer", topic: "Uzorak", lead: "Obrazloži odabir." }, "pair-create", "pair-add", "pair-cancel", "pair"],
  ] as const) {
    await go(tool);
    for (const [key, value] of Object.entries(fields)) await frame.locator("#cc-" + key).fill(value);
    await click("cc-" + create);
    await control(add).press("Enter");
    await expect(frame.locator("#cc-anchor")).toBeFocused();
    await control(cancel).press("Enter");
    await expect(control(add)).toBeFocused();
    await control(add).press("Enter");
    await control(select).press("Enter");
    await expect(control(select)).toHaveAttribute("aria-pressed", "true");
    await expect(control(select)).toBeFocused();
  }
});

test("mobile co-mentor agreement remains private and transferable only on its original passage", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 700 });
  const { frame, go, click } = await openReview(page, 0);
  const original = { id: "2", text: "Na uzorku 12 i 8 biljaka prosjek je 10." };
  const other = { id: "3", text: "Uvjeti rasta utječu na prinos." };
  const agreement = "Objasni uzorak i prikaži izračun prosjeka.";
  const transfer = frame.locator("[data-do=cc-pair-comment]");
  await go(25);
  await frame.locator("#cc-partner").fill("Iva Primjer");
  await frame.locator("#cc-topic").fill("Uzorak");
  await frame.locator("#cc-lead").fill("Objasni uzorak.");
  await click("cc-pair-create");
  await frame.locator("#cc-view").fill("Prikaži izračun.");
  await click("cc-view");
  await frame.locator("#cc-consensus").fill(agreement);
  await click("cc-propose");
  await click("cc-other");
  await click("cc-agree");
  await expect(transfer).toBeVisible();
  const reopen = async (rows: typeof original[]) => {
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent("test-reopen-work", { detail })), rows);
    await expect(frame.getByRole("searchbox")).toBeVisible();
    await go(25);
    await expect(frame.getByText(agreement, { exact: true })).toBeVisible();
    await expect(frame.locator("[data-do=cc-pair-add]")).toBeEnabled();
  };
  await reopen([other, original]);
  await expect(transfer).toBeVisible();
  await reopen([other, { ...original, text: original.text + " Uzorak je proširen." }]);
  await expect(transfer).toHaveCount(0);
  await reopen([other]);
  await expect(transfer).toHaveCount(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-action", "studio-comment");
});

test("readiness previews a return and acceptance without ever copying a private decision into a reply", async ({ page }) => {
  const { frame, go, click } = await openReview(page, 0);
  const host = page.locator("body");
  const field = frame.locator("#cc-comment");
  const invitation = "Priprema za pregled\nKrug 1, nacrt\nObjasni prosjek.";
  const replies: { role: string; body: string }[] = [];
  const append = async (role: string, body: string) => {
    replies.push({ role, body });
    const topic = { number: 9, block: "2", kind: "readiness", count: replies.length + 1, revision: 1,
      closed: false, body: invitation, start: 0, quote: "Na uzorku 12 i 8 biljaka prosjek je 10.", replies };
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent("test-discussion", { detail })),
      { available: true, submitted: false, rounds: [], topics: [topic] });
  };

  await go(20);
  await frame.locator("#cc-focus").fill("Objasni prosjek.");
  await click("cc-ready-save");
  await frame.locator("#cc-read-note").fill("Privatno o radu.");
  await field.fill("Privatno o točki.");
  await click("cc-ready-invite");
  await expect(host).toHaveAttribute("data-action", "studio-comment");
  await expect(host).toHaveAttribute("data-target", "2");
  await expect(host).toHaveAttribute("data-preview", invitation);
  await append("student", "Prosjek je 10.");
  await expect(frame.getByText("Prosjek je 10.", { exact: true })).toBeVisible();
  await expect(field).toHaveValue("");
  await field.fill("Dodaj izračun.");
  await click("cc-ready-again");
  const revision = "Za vježbu\nDodaj izračun.";
  await expect(host).toHaveAttribute("data-action", "studio-defence-preview");
  await expect(host).toHaveAttribute("data-preview", revision);
  await append("teacher", revision);
  await expect(frame.getByText("Čeka se dopuna.")).toBeVisible();
  await append("student", "(12 + 8) / 2 = 10.");
  await expect(field).toHaveValue("");
  await click("cc-ready-ok");
  await expect(host).toHaveAttribute("data-preview", "Spremnost je potvrđena.");
  await append("teacher", "Spremnost je potvrđena.");
  await expect(frame.getByText("Sve su točke pripreme potvrđene.")).toBeVisible();
  await expect(frame.locator("#cc-read-note")).toHaveValue("Privatno o radu.");
  await expect(host).not.toHaveAttribute("data-notes", /Privatno/);
});

test("repeat revisions never retarget mentor agreements or preparation to identical text elsewhere", async ({ page }) => {
  const original = { id: "2", text: "Na uzorku 12 i 8 biljaka prosjek je 10." };
  const duplicate = { ...original, id: "3" };
  const anchor = { pid: "p32", text: original.text, version: "" };
  const final = "Objasni izračun prosjeka.";
  const focus = "Obrazloži uzorak.";
  const { frame, go, click } = await openReview(page, 0, duplicate.text, false, { coaching: {
    questions: [], hints: [], cards: [], partner: "Iva",
    ready: [{ ...anchor, id: "r", focus, status: "ready", comment: "Privatna odluka.", reflection: "" }],
    pairs: [{ ...anchor, id: "p", topic: "Prosjek", lead: "Privatni prijedlog.", partner: "Iva", second: "Izračun.", notes: [], final }],
  } });
  const host = page.locator("body");
  await go(25);
  await expect(frame.locator("[data-do=cc-pair-comment]")).toBeVisible();
  for (const rows of [
    [{ ...original, text: original.text + " Prva dorada." }, duplicate],
    [duplicate, { ...original, text: original.text + " Druga dorada." }],
    [duplicate],
    [duplicate, original],
  ]) {
    await page.evaluate(detail => window.dispatchEvent(new CustomEvent("test-reopen-work", { detail })), rows);
    await expect(frame.getByRole("searchbox")).toBeVisible();
    for (const [tool, action, body] of [
      [25, "cc-pair-comment", final],
      [20, "cc-ready-invite", "Priprema za pregled\nKrug 1, nacrt\n" + focus],
    ] as const) {
      await go(tool);
      await expect(frame.locator(".cc-wrap")).toContainText(tool === 25 ? final : focus);
      if (!rows.includes(original)) {
        await expect(frame.locator(`[data-do="${action}"]`)).toHaveCount(0);
        await expect(host).not.toHaveAttribute("data-action", "studio-comment");
        continue;
      }
      await click(action);
      await expect(host).toHaveAttribute("data-preview", body);
      await expect(host).toHaveAttribute("data-target", original.id);
    }
  }
});

test("mobile co-mentor transfer keeps the full agreement and separate short drafts", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  const point = { pid: "p32", text: "Na uzorku 12 i 8 biljaka prosjek je 10.", version: "", partner: "Iva Primjer",
    lead: "Prvi prijedlog.", second: "Drugi prijedlog.", notes: [], date: "Danas" };
  const full = "Uputa za mentore. ".repeat(120).slice(0, 1996) + "Kraj.";
  const pairs = [
    { ...point, id: "a", topic: "Uzorak", final: full },
    { ...point, id: "b", topic: "Postupak", final: "Druga uputa. " + full },
  ];
  const { frame, go, click } = await openReview(page, 0, undefined, false, { coaching: { pairs } });
  await go(25);
  const draft = frame.locator("#cc-short");
  const select = (name: string) => frame.locator("[data-do=cc-pair]").filter({ hasText: name }).click();
  const host = page.locator("body");
  await expect(draft).toHaveValue(full);
  expect(await frame.locator(".d-scroll").evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await draft.fill("  Provjeri broj biljaka.  ");
  await select("Postupak");
  await expect(draft).toHaveValue("Druga uputa. " + full);
  await draft.fill("Objasni postupak.");
  await select("Uzorak");
  await expect(draft).toHaveValue("  Provjeri broj biljaka.  ");
  await expect(frame.locator(".d-quote").filter({ hasText: "Kraj." })).toHaveText(full);
  await expect(host).not.toHaveAttribute("data-action", "studio-comment");
  await click("cc-pair-comment");
  await expect(host).toHaveAttribute("data-target", "2");
  await expect(host).toHaveAttribute("data-preview", "Provjeri broj biljaka.");
  await expect(host).not.toHaveAttribute("data-notes", /Provjeri broj biljaka|Objasni postupak/);
});

test("teacher privately links an introductory question to its finding and conclusion on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 740 });
  const { frame, go, click } = await openReview(page, 0, undefined, true);
  const host = page.locator("body");
  const name = frame.locator("#df-name");
  await go(32);
  await click("df-new-goal");
  await name.fill("Koji uvjeti utječu na prinos?");
  await frame.locator("#df-finding").selectOption("p33");
  await frame.locator("#df-end").selectOption("p35");
  await click("df-only-open");
  await expect(name).toHaveValue("Koji uvjeti utječu na prinos?");
  await expect(host).not.toHaveAttribute("data-notes", /Koji uvjeti/);
  await click("df-save-goal");
  await expect(host).toHaveAttribute("data-notes", /Koji uvjeti/);
  await expect(frame.locator("[data-do=df-map]")).toHaveAttribute("data-id", "p32");
  await expect(frame.locator("[data-do=df-ask]")).toHaveAttribute("data-id", "p32");
  await click("df-only-open");
  await click("df-resolve");
  await expect(frame.getByText("Nema otvorenih najava.")).toBeVisible();
  await click("df-only-open");
  await expect(frame.locator("[data-do=df-resolve]")).toContainText("Ponovno otvori");
  await click("df-edit-goal");
  await name.fill("Kako se prinos mijenja?");
  await go(21);
  await go(32);
  await click("df-edit-goal");
  await expect(name).toHaveValue("Kako se prinos mijenja?");
  await click("df-save-goal");
  await expect(frame.locator("[data-do=df-resolve]")).toContainText("Označi zatvorenim");
  await expect(host).not.toHaveAttribute("data-action", "studio-comment");
});

test("imported activity counts support the sample plot and a targeted check without cross-table assumptions", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const { frame, go, click } = await openReview(page, 0);
  await go(28);
  await click("ev-add-table");
  await frame.locator("#ev-name").fill("Aktivnosti");
  await frame.locator("#ev-raw").fill("Praćenje objava;Ukupno;Aktivni\nSvaki dan;60;38\nRjeđe;60;24\nNitko;0;0");
  await click("ev-confirm-table");
  const legend = frame.locator(".ev-legend");
  await expect(legend).toHaveCount(3);
  await expect(legend.first()).toContainText("63,3 %");
  await expect(legend.last()).toContainText("—");
  await click("ev-values");
  await expect(frame.locator("#ev-value")).toHaveValue("38");
  await click("ev-evidence");
  const add = async (name: string, raw: string) => {
    await frame.locator(".d-content [data-do=ev-new-table]").click();
    await frame.locator("#ev-name").fill(name);
    await frame.locator("#ev-raw").fill(raw);
    await click("ev-confirm-table");
  };
  await add("Drugi podaci", "Skupina;Ukupno;Neaktivni\nA;2;3");
  await expect(legend).toHaveCount(0);
  await add("Iznosi", "Skupina;Ukupno;Aktivni\nA;1;2,5");
  await expect(legend).toHaveCount(0);
  await add("Provjera", "Skupina;Aktivni;Ukupno\nB;68;60");
  await expect(legend).toContainText("68 / 60");
  await click("ev-audit");
  await expect(frame.getByText("Aktivnih ima više nego sudionika u skupini.")).toHaveCount(1);
  await expect(frame.getByText("Veličina uzorka", { exact: true })).toHaveCount(0);
  await click("ev-values");
  await expect(frame.locator("#ev-value")).toHaveValue("68");
});

test("private introduction links require distinct paragraphs and save only to notes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { frame, go, click } = await openReview(page, 1, undefined, true);
  await go(32);
  await click("df-new-goal");
  await frame.locator("#df-name").fill("Kako raste prinos?");
  await frame.locator("#df-start").selectOption("p32");
  await frame.locator("#df-finding").selectOption("p33");
  await frame.locator("#df-end").selectOption("p33");
  await click("df-save-goal");
  await expect(frame.locator("#df-name")).toHaveValue("Kako raste prinos?");
  await frame.locator("#df-end").selectOption("p35");
  await click("df-save-goal");
  await expect(frame.getByRole("heading", { name: "Kako raste prinos?" })).toBeVisible();
  const links = async () => page.evaluate(() => JSON.parse(document.body.dataset.notes || "{}").drafting?.pledges);
  await expect.poll(links).toMatchObject([{ start: "p32", finding: "p33", end: "p35", closed: false }]);
  await click("df-remove-goal");
  await click("df-delete-goal");
  await expect.poll(links).toEqual([]);
  expect(await page.evaluate(() => document.body.dataset.action)).not.toBe("studio-comment");
});
