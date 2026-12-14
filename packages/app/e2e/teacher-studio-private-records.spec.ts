import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "./fixtures/test";

// Run the actual review iframe. Its parent records actionable messages separately from private saves.
async function review(page: Page, tool: 25 | 60) {
  const shell = "/aplikacija/teacher-studio-records-test";
  await page.route("**" + shell, route => route.fulfill({ contentType: "text/html", body: "<body></body>" }));
  await page.goto(shell);
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0";
    frame.sandbox.add("allow-scripts", "allow-downloads");
    frame.src = "/aplikacija/studio60/review.html";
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
      port.postMessage({
        type: "studio-init", title: "Test", version: 1, status: "ready", notes: {},
        blocks: [{ id: "first", text: "Prvi odlomak." }, { id: "second", text: "Drugi odlomak." }],
      });
    });
    document.body.append(frame);
  });
  const frame = page.frameLocator("iframe");
  const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
  await search.fill(String(tool));
  await search.press("Enter");
  const click = (key: string) => frame.locator(`[data-do="${key}"]`).first().click();
  const actions = async () => JSON.parse(await page.locator("body").getAttribute("data-actions") ?? "[]");
  return { frame, click, actions };
}

test("a private passport entry stays private until a comment draft is requested", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  await expect(frame.locator(".wt-stage")).toContainText("Privatni zapis");
  await expect(frame.locator(".wt-passport")).not.toContainText(/Javni zapis|objema ulogama|javnih zapisa/);
  const body = "Dogovor o doradi drugog odlomka.";
  await frame.locator("#wt-entry").fill(body);
  await frame.locator("#wt-linked").selectOption({ index: 0 });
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
  await click("prepare-record");
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "second", quote: "Drugi odlomak.", body }]);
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

test("preparing a comment directly from the passport does not publish or add a milestone", async ({ page }) => {
  const { frame, click, actions } = await review(page, 60);
  await click("add");
  await frame.locator("#wt-entry").fill("Nacrt komentara.");
  await click("prepare-entry");
  await expect.poll(actions).toEqual([{ type: "studio-comment", id: "first", quote: "Prvi odlomak.", body: "Nacrt komentara." }]);
  await expect(frame.locator(".wt-band")).toContainText("Privatni zapisi · 0");
});

test("agreeing as a second mentor only prepares the final instruction on explicit request", async ({ page }) => {
  const { frame, click, actions } = await review(page, 25);
  await frame.locator("#cc-anchor").selectOption({ index: 1 });
  await frame.locator("#cc-partner").fill("Komentor");
  await frame.locator("#cc-topic").fill("Tema");
  await frame.locator("#cc-lead").fill("Prva privatna bilješka.");
  await click("cc-pair-create");
  await frame.locator("#cc-view").fill("Druga privatna bilješka.");
  await click("cc-view");
  const body = "Pojasni zaključak u drugom odlomku.";
  await frame.locator("#cc-consensus").fill(body);
  await click("cc-propose");
  await click("cc-other");
  await click("cc-agree");
  await expect(frame.locator(".cc-wrap")).toContainText("Uputa je privatna.");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /"final":"Pojasni zaključak/);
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
