import { expect, test, type Page } from "./fixtures/test";

async function openAnalysis(page: Page) {
  const shell = "/aplikacija/teacher-studio-analysis-test";
  await page.route("**" + shell, route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(shell);
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:none";
    frame.sandbox.add("allow-scripts");
    frame.src = "/aplikacija/studio60/review.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      port.onmessage = ({ data }) => {
        if (data.type === "studio-save") document.body.dataset.notes = data.state;
        else document.body.dataset.action = data.type;
      };
      port.postMessage({
        type: "studio-init", title: "Test", version: 1, status: "ready", notes: {},
        blocks: [{ id: "p1", text: "Dva mjerenja." }],
      });
    });
    document.body.append(frame);
  });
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
