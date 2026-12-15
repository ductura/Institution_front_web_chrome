import { expect, test, type Page } from "./fixtures/test";

// One synthetic review channel for tools already open when the first text arrives.
async function emptyReview(page: Page, tool: number, existing = false) {
  const shell = "/aplikacija/teacher-studio-first-text";
  await page.route("**" + shell, route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(shell);
  await page.evaluate(({ tool, existing }) => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:none";
    frame.sandbox.add("allow-scripts");
    frame.src = "/aplikacija/studio60/review.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      port.onmessage = ({ data }) => {
        if (data.type === "studio-save") document.body.dataset.notes = data.state;
        if (["studio-jump", "studio-index-jump", "studio-comment"].includes(data.type)) document.body.dataset.target = data.id;
      };
      const chapter = { id: "h", text: "Tlo", level: 1 };
      const first = { id: "s1", name: "Rast biljaka" };
      const garden = tool <= 9;
      const blocks = garden
        ? [chapter, { id: "a", text: "Sadnja u vrtu." }, { id: "b", text: "Prinosi rastu." }]
        : [{ id: "2", text: "Biljke rastu na svjetlu." }, { id: "3", text: "Voda je važna." }];
      window.addEventListener("first-text", () => port.postMessage({
        type: "studio-first-text", title: "Test", blocks,
        sources: [first, { id: "s2", name: "Voda i tlo", blocks: ["2"] }],
        indexItems: garden ? [{ id: "t", kind: "table", caption: "Urod", section: "h", after: 1 }] : [],
      }));
      port.postMessage({
        type: "studio-init", title: "Test", status: "ready", blocks: tool === 8 ? [chapter] : [],
        sources: existing ? [first] : [],
        notes: {
          creative: { board: { cards: [{ id: "k1", head: "Zapažanje", body: "", pid: "p33", x: 27, y: 27, t: 1, by: "Nastavnik" }], edges: [], paths: [] } },
          drafting: { pairs: [], pledges: [], shelf: [{ id: "s1", text: "Sačuvani tekst", heading: "Uvod" }] },
        },
      });
    });
    document.body.appendChild(frame);
  }, { tool, existing });
  const frame = page.frameLocator("iframe");
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  await search.fill(String(tool));
  await search.press("Enter");
  await expect(frame.locator("#d30-title")).toBeVisible();
  return { frame, start: () => page.evaluate(() => window.dispatchEvent(new Event("first-text"))) };
}

test("a consultation card recovers its saved link without moving the caret or overwriting an explicit unlink", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 29);
  const body = frame.locator("#dcBody");
  const target = frame.locator("#dcTarget");
  await body.fill("Potrebno objašnjenje");
  await body.press("Home");
  await start();
  await expect(target).toHaveValue("p33");
  await expect(frame.locator(".dc-card-link")).toContainText("Test");
  await expect(body).toBeFocused();
  await expect(body).toHaveJSProperty("selectionStart", 0);
  await expect(frame.locator(".dc-inspector .d-quote")).toHaveText("Voda je važna.");
  await target.selectOption("p32");
  await expect(frame.locator(".dc-inspector .d-quote")).toHaveText("Biljke rastu na svjetlu.");
  await target.selectOption("");
  await frame.locator("[data-do=newCard]").click();
  await frame.locator("#dcCardPicker").selectOption("k1");
  await expect(body).toHaveValue("Potrebno objašnjenje");
  await expect(target).toHaveValue("");
  await expect(frame.locator(".dc-inspector .d-quote")).toBeHidden();
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("viewing paragraph differences keeps the exact recommendation draft private until save", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 31);
  await expect(frame.locator(".d-empty")).toBeVisible();
  await start();
  const note = frame.locator("#df-note-1");
  await note.fill("Dopuni uzorak.  ");
  await frame.locator("[data-do=df-diff]").click();
  await expect(note).toHaveValue("Dopuni uzorak.  ");
  await frame.locator("#df-active").selectOption("p33");
  await expect(frame.locator("#df-note-2")).toHaveValue("");
  await frame.locator("#df-active").selectOption("p32");
  await expect(note).toHaveValue("Dopuni uzorak.  ");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
  await frame.locator("[data-do=df-review]").click();
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Dopuni uzorak/);
});

test("a populated shelf gains the first live paragraph without dropping the saved extract", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 36);
  await expect(frame.locator(".df-extract")).toContainText("Sačuvani tekst");
  await start();
  await expect(frame.locator("#df-active")).toHaveValue("p32");
  await expect(frame.locator(".df-extract")).toContainText("Sačuvani tekst");
  await frame.locator(".df-source + .d-row [data-do=df-jump]").click();
  await expect(page.locator("body")).toHaveAttribute("data-target", "2");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("first text populates the open index and keeps the selected filter", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 9);
  const filter = frame.locator("#src-filter");
  await filter.selectOption("table");
  await filter.focus();
  await start();
  await expect(frame.locator(".src-item")).toContainText("Urod");
  await expect(filter).toBeFocused();
  await expect(filter).toHaveValue("table");
  await expect(frame.locator("[data-do=src-add]")).toBeVisible();
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
  await frame.locator("[data-do=src-index-jump]").click();
  await expect(page.locator("body")).toHaveAttribute("data-target", "t");
});

test("first text activates PDF paragraph selection without replacing the file control", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 2);
  const upload = await frame.locator("#src-upload").elementHandle();
  await start();
  await expect(frame.locator(".src-excerpt")).toHaveText("Sadnja u vrtu.");
  expect(await upload!.evaluate(el => el.isConnected)).toBe(true);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
  await frame.locator("#src-block").selectOption({ index: 1 });
  await expect(frame.locator(".src-excerpt")).toHaveText("Prinosi rastu.");
});

test("first paragraph in an existing heading preserves an unsubmitted reading query", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 8);
  const search = frame.locator("#src-search");
  await search.fill("vrtu");
  await search.press("Home");
  await start();
  await expect(frame.locator("#src-pane-left")).toContainText("Sadnja u vrtu.");
  await expect(search).toHaveValue("vrtu");
  await expect(search).toBeFocused();
  await expect(search).toHaveJSProperty("selectionStart", 0);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
  await search.press("Enter");
  await expect(frame.locator("#src-pane-right mark")).toHaveText("vrtu");
});

test("first text keeps the unlinked quotation draft while offering new references and passages", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 45, true);
  const quote = frame.locator("#lit-quote");
  await quote.fill("Nedovršen navod");
  await quote.press("Home");
  await start();
  await expect(frame.locator("#lit-cite-anchor option")).toHaveCount(3);
  await expect(frame.locator("#lit-cite-anchor")).toHaveValue("");
  await expect(frame.locator("#lit-cite-ref option:checked")).toHaveText("Rast biljaka");
  await expect(frame.locator("#lit-cite-ref option")).toHaveCount(2);
  await expect(quote).toHaveValue("Nedovršen navod");
  await expect(quote).toBeFocused();
  expect(await quote.evaluate(node => (node as HTMLTextAreaElement).selectionStart)).toBe(0);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

for (const [tool, selector] of [[33, "#lit-anchor"], [43, "#lit-all"], [44, "#lit-rel-who"], [45, "#lit-cite-ref"]] as const) {
  test("first text activates literature tool " + tool + " without reopening it", async ({ page }) => {
    const { frame, start } = await emptyReview(page, tool, tool === 33);
    await expect(frame.locator(selector)).toHaveCount(0);
    await start();
    await expect(frame.locator(selector)).toBeVisible();
    await expect(page.locator("body")).not.toHaveAttribute("data-notes");
  });
}

for (const width of [400, 1440]) {
  test(`mentoring lenses at ${width} accept the first paragraph while a tab has keyboard focus`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const { frame: studio, start } = await emptyReview(page, 40);
    const lens = studio.getByRole("button", { name: "Argumentacija", exact: true });
    await lens.focus();
    await start();
    const picker = studio.locator("#mn-lens-pick");
    await expect(picker.locator("option")).toHaveCount(2);
    await expect(lens).toBeFocused();
    await lens.press("Enter");
    await expect(lens).toHaveAttribute("aria-pressed", "true");
    const draft = studio.locator("#mn-lens-text");
    await draft.fill("Provjeri prinos");
    await picker.selectOption({ index: 1 });
    await expect(draft).toHaveValue("");
    await draft.fill("Provjeri veličinu uzorka");
    await picker.selectOption({ index: 0 });
    await expect(draft).toHaveValue("Provjeri prinos");
    await studio.locator("#mn-privacy").selectOption("shared");
    await studio.locator("[data-do=mn-lens-save]").click();
    await expect(page.locator("body")).toHaveAttribute("data-target", "2");
    await expect(page.locator("body")).not.toHaveAttribute("data-notes");
  });
}

test("a pristine citation starts on the first paragraph without saving a link", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 45, true);
  const target = frame.locator("#lit-cite-anchor");
  await expect(target).toHaveValue("");
  await start();
  await expect(target).toHaveValue("p32");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("a keyboard user keeps the preparation heading when the text arrives", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 20);
  const heading = frame.locator("#d30-title");
  await expect(heading).toBeFocused();
  await start();
  await expect(frame.locator("#cc-anchor option")).toHaveCount(2);
  await expect(heading).toBeFocused();
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("a new untouched desk receives its first paragraph and source without saving", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 51);
  await expect(frame.locator(".wt-card")).toHaveCount(1);
  await start();
  await expect(frame.locator(".wt-card")).toHaveCount(3);
  await expect(frame.locator(".wt-ptext")).toHaveText("Biljke rastu na svjetlu.");
  await expect(frame.locator(".wt-source")).toContainText("Rast biljaka");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});

test("a custom desk keeps its cards and pending layout name when text arrives", async ({ page }) => {
  const { frame, start } = await emptyReview(page, 51);
  await frame.locator(".wt-presets summary").click();
  const preset = frame.locator("#wt-preset");
  await preset.fill("Moj raspored");
  await start();
  await expect(frame.locator("#wt-item option")).toHaveCount(2);
  await expect(frame.locator(".wt-card")).toHaveCount(1);
  await expect(preset).toHaveValue("Moj raspored");
  await expect(preset).toBeFocused();
  await expect(page.locator("body")).not.toHaveAttribute("data-notes");
});
