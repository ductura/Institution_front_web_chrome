import { expect, test, type Page } from "./fixtures/test";

async function openAnalysis(page: Page, empty = false) {
  const shell = "/aplikacija/teacher-studio-analysis-test";
  await page.route("**" + shell, route => route.fulfill({
    contentType: "text/html", body: '<meta name="viewport" content="width=device-width, initial-scale=1"><body></body>',
  }));
  await page.goto(shell);
  await page.evaluate(empty => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:none";
    frame.sandbox.add("allow-scripts");
    frame.src = "/aplikacija/studio60/studio.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      port.onmessage = ({ data }) => {
        if (data.type === "studio-save") document.body.dataset.notes = data.state;
        else document.body.dataset.action = data.type;
      };
      const blocks = [{ id: "p1", text: "Dva mjerenja." }];
      if (empty) window.addEventListener("first-paragraph", () => {
        port.postMessage({ type: "studio-first-text", title: "Test", blocks });
      });
      port.postMessage({
        type: "studio-init", title: "Test", version: empty ? undefined : 1, status: "ready", notes: {},
        blocks: empty ? [] : blocks,
      });
    });
    document.body.append(frame);
  }, empty);
  const frame = page.frameLocator("iframe");
  const field = (name: string) => frame.locator("#sc-" + name);
  const click = (name: string) => frame.locator('[data-do="sc-' + name + '"]').first().click();
  async function add(name: string, text: string) {
    await click("import");
    await field("name").fill(name);
    await field("raw").fill(text);
    await click("save-local");
    await expect(field("set").locator("option:checked")).toHaveText(name);
  }
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  await search.fill("34");
  await search.press("Enter");
  await add("Mjerenja", "Uzorak;Broj\nA;20\nB;8");
  return { frame, field, click, add };
}

test("the mobile import and chart source keep their layout and disclose private storage", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  const { frame, click } = await openAnalysis(page);
  await click("import");
  const disclosure = frame.locator(".sc-storage summary");
  const detail = frame.locator(".sc-storage p");
  await expect(disclosure).toContainText("Uvezi tablicu bez osobnih podataka");
  await expect(disclosure).toContainText("Privatno na poslužitelju");
  await expect(disclosure).toBeVisible();
  await expect(detail).toBeHidden();
  const lines = await disclosure.evaluate(async el => {
    await el.ownerDocument.fonts.ready;
    return el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight);
  });
  expect(lines).toBeCloseTo(3, 1);
  await frame.locator("#sc-name").fill("Novi podaci");
  await disclosure.press("Enter");
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("privatne bilješke uz ovaj rad na poslužitelju");
  await expect(detail).toContainText("Podaci i dokazi");
  await disclosure.press("Enter");
  await expect(detail).toBeHidden();
  await expect(frame.locator("#sc-name")).toHaveValue("Novi podaci");
  await click("cancel");
  await click("chart");
  await click("cell");
  await expect(frame.getByText("Privatna analitička kopija", { exact: true })).toBeVisible();
  await disclosure.click();
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("na poslužitelju");
  await expect(detail).toContainText("tablica i sve njezine veze");
  await disclosure.click();
  const edit = frame.getByRole("button", { name: "Uredi ćeliju B2 · 20" });
  await expect(edit).toBeVisible();
  const rows = frame.locator(".sc-table tbody tr");
  expect((await rows.first().boundingBox())!.height).toBeCloseTo((await rows.last().boundingBox())!.height, 1);
  if (await page.evaluate(() => matchMedia("(pointer:coarse)").matches)) {
    expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await edit.click();
  await frame.locator("#ev-value").fill("24");
  await frame.locator("[data-do=ev-set-value]").click();
  await frame.locator("[data-do=ev-calculate]").click();
  await expect(frame.locator(".sc-answer")).toContainText("16,0");
  await click("cell");
  await frame.getByRole("button", { name: "Ukloni privatnu tablicu" }).click();
  await expect(frame.locator("[data-do=ev-delete]")).toBeVisible();
  await frame.locator("[data-do=ev-cancel]").click();
  await expect(frame.locator("#ev-set option:checked")).toHaveText("Mjerenja");
  await expect(frame.locator("#ev-set option")).toHaveCount(1);
});

test.describe("touch chart source", () => {
  test.use({ hasTouch: true, viewport: { width: 320, height: 540 } });

  test("the last cell keeps its full touch target after scrolling", async ({ page }) => {
    const { frame, click, add } = await openAnalysis(page);
    await add("Dugi uzorak", ["Redak;Broj", ...Array.from({ length: 60 }, (_, i) => `R${i};${i}`)].join("\n"));
    await click("chart");
    await frame.locator(".sc-bar").last().click();
    await click("cell");
    const source = frame.getByRole("button", { name: "Uredi ćeliju B61 · 59" });
    await expect(source).toBeInViewport({ ratio: 0.99 });
    expect((await source.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
});

test("keyboard users can correct a private import and return from a chart cell", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 900 });
  const { frame, field, click } = await openAnalysis(page);
  const control = (key: string) => frame.locator('[data-do="sc-' + key + '"]').first();
  await control("import").press("Enter");
  await expect(field("name")).toBeFocused();
  await field("name").fill("Mjerenja");
  await field("raw").fill("Uzorak;Broj\nA;tekst");
  await control("save-local").press("Enter");
  await expect(field("name")).toBeFocused();
  await field("name").fill("Novi uzorak");
  await control("save-local").press("Enter");
  await expect(field("raw")).toBeFocused();
  await expect(field("raw")).toHaveValue("Uzorak;Broj\nA;tekst");
  await control("cancel").press("Enter");
  await expect(control("import")).toBeFocused();
  await click("chart");
  await control("cell").press("Enter");
  await expect(control("edit-cell")).toBeFocused();
  await control("cancel").press("Enter");
  await expect(control("cell")).toBeFocused();
  await expect(field("set").locator("option")).toHaveCount(1);
});

test("viewing the saved source keeps the current table and unconfirmed trial values separate", async ({ page }) => {
  const { frame, field, click, add } = await openAnalysis(page);
  await click("save");
  await add("Drugi skup", "Uzorak;Broj\nC;9\nD;5");
  await field("label").fill("Novi račun");
  await click("trial");
  await click("begin");
  await field("in0").fill("20,0");
  await click("table");
  await expect(frame.getByRole("heading", { name: "Mjerenja", exact: true })).toBeVisible();
  await expect(frame.locator(".sc-table")).toContainText("20");
  await click("cancel");
  await expect(field("in0")).toHaveValue("20,0");
  await field("in1").fill("8");
  await click("verify-input");
  await field("answer").fill("12,00");
  await click("table");
  await click("cancel");
  await expect(field("answer")).toHaveValue("12,00");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /20,0|12,00|Novi račun/);
  await click("verify");
  await expect(frame.getByRole("heading", { name: "Rezultati se podudaraju" })).toBeVisible();
  await click("reset");
  await click("begin");
  await expect(field("in0")).toHaveValue("");
  await click("calculate");
  await expect(field("set").locator("option:checked")).toHaveText("Drugi skup");
  await expect(field("label")).toHaveValue("Novi račun");
  await expect(page.locator("body")).not.toHaveAttribute("data-action");
});

test("chart controls keep pending filters until apply or reset without filtering early", async ({ page }) => {
  const { frame, field, click } = await openAnalysis(page);
  await click("chart");
  await field("filter").fill("A");
  await field("min").fill("18,3");
  await click("style");
  await click("cell");
  await click("cancel");
  await expect(field("filter")).toHaveValue("A");
  await expect(field("min")).toHaveValue("18,3");
  await expect(frame.locator(".sc-bar")).toHaveCount(2);
  await click("filter");
  await expect(frame.locator(".sc-bar")).toHaveCount(1);
  await field("min").fill("51,7");
  await click("reset-chart");
  await expect(field("min")).toHaveValue("");
  await expect(frame.locator(".sc-bar")).toHaveCount(2);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /18,3|51,7/);
});

test("chart sorting and filtering respect the exact cell values and signed ratios", async ({ page }) => {
  const { frame, field, click, add } = await openAnalysis(page);
  await add("Velike vrijednosti", "Redak;Broj\nA;9007199254740993\nB;9007199254740992");
  await click("chart");
  const bars = frame.locator(".sc-bar");
  await field("sort").selectOption("up");
  await expect(bars.first()).toContainText("9007199254740992");
  await field("min").fill("9007199254740993");
  await click("filter");
  await expect(bars).toHaveCount(1);
  await expect(bars.first()).toContainText("9007199254740993");
  await add("Udjeli", "Redak;Osnovica;Dio\nA;-3;1\nB;3;1\nC;-3;-2");
  await field("min").fill("33,333333333333334");
  await click("filter");
  await expect(bars).toHaveCount(1);
  await expect(bars.first()).toContainText("66,67 %");
});

test("the first paragraph updates the calculation picker without linking or losing a pending title", async ({ page }) => {
  const { field, frame } = await openAnalysis(page, true);
  await field("label").fill("Nedovršeni račun");
  await expect(field("pid").locator("option")).toHaveCount(1);
  await page.evaluate(() => window.dispatchEvent(new Event("first-paragraph")));
  await expect(field("pid").locator("option")).toHaveCount(2);
  await expect(field("label")).toBeFocused();
  await expect(field("label")).toHaveValue("Nedovršeni račun");
  await expect(field("pid")).toHaveValue("");
  await field("pid").selectOption({ index: 1 });
  await expect(frame.locator(".d-quote")).toContainText("Dva mjerenja.");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Nedovršeni račun/);
});

test("unfinished calculations and chart filters stay with each source", async ({ page }) => {
  const { field, frame, click, add } = await openAnalysis(page);
  await field("label").fill("Prvi nacrt");
  await field("op").selectOption("plus");
  await click("chart");
  await click("style");
  await frame.locator(".sc-bar").last().click();
  await field("min").fill("3,71");
  await add("Drugi skup", "Uzorak;Broj\nC;9\nD;5");
  await expect(field("min")).toHaveValue("");
  await field("set").selectOption({ label: "Mjerenja" });
  await expect(field("min")).toHaveValue("3,71");
  await expect(frame.locator(".sc-bar[aria-pressed=true] .sc-dot")).toBeVisible();
  await expect(frame.locator(".sc-bar[aria-pressed=true]")).toContainText("B");
  await frame.locator(".su-alati").click();
  const search = frame.getByRole("searchbox");
  await search.fill("34");
  await search.press("Enter");
  await expect(field("label")).toHaveValue("Prvi nacrt");
  await expect(field("op")).toHaveValue("plus");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Prvi nacrt|3,71/);
});

test("switching saved calculations keeps verification inputs separate until explicit reset", async ({ page }) => {
  const { field, click } = await openAnalysis(page);
  await field("label").fill("Prvi");
  await click("save");
  await field("label").fill("Drugi");
  await click("save");
  await click("trial");
  await click("begin");
  await field("in0").fill("20,00");
  await field("saved").selectOption({ index: 1 });
  await click("begin");
  await expect(field("in0")).toHaveValue("");
  await field("in0").fill("20");
  await field("in1").fill("8");
  await click("verify-input");
  await field("answer").fill("12,01");
  await field("saved").selectOption({ index: 0 });
  await expect(field("in0")).toHaveValue("20,00");
  await field("saved").selectOption({ index: 1 });
  await expect(field("answer")).toHaveValue("12,01");
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /20,00|12,01/);
});
