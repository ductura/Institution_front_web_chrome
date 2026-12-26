import { expect, test, type Page } from "./fixtures/test";

// A real review iframe with an isolated manuscript and no write endpoints.
async function review(page: Page) {
  const shell = "/aplikacija/teacher-studio-mentoring-test";
  await page.route("**" + shell, route => route.fulfill({
    contentType: "text/html", body: "<body></body>",
  }));
  await page.goto(shell);
  await page.evaluate(() => {
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:none";
    frame.sandbox.add("allow-scripts", "allow-downloads");
    frame.src = "/aplikacija/studio60/studio.html";
    window.addEventListener("message", event => {
      if (event.source !== frame.contentWindow || event.data?.type !== "studio-ready") return;
      const port = event.ports[0]!;
      let ticket: number;
      port.onmessage = ({ data }) => {
        if (data.type === "studio-save") {
          ticket = data.ticket;
          document.body.dataset.notes = data.state;
        }
        if (data.type === "studio-example") document.body.dataset.example = JSON.stringify(data);
        if (data.type === "studio-comment") document.body.dataset.comment = data.body;
        if (data.type === "studio-defence-preview") document.body.dataset.reply = data.body;
      };
      window.addEventListener("saved", () => port.postMessage({ type: "studio-status", ticket, status: "saved" }));
      window.addEventListener("discussion", event => {
        port.postMessage({ type: "studio-defence", feed: (event as CustomEvent).detail });
      });
      port.postMessage({
        type: "studio-init", title: "Test", version: 1, status: "ready", notes: {},
        defence: { available: true, submitted: false, topics: [], rounds: [] },
        blocks: [{ id: "1", text: "Koji je prosjek?" }, { id: "2", text: "Mjerenja dvaju uzoraka." },
          { id: "3", text: "Prosjek je osam." }],
      });
    });
    document.body.appendChild(frame);
  });
  const frame = page.frameLocator("iframe");
  const field = (name: string) => frame.locator("#mn-" + name);
  const click = async (name: string) => {
    const button = frame.locator('[data-do="mn-' + name + '"]');
    if (["method-share", "method-reply", "meaning-invite", "meaning-share", "meaning-publish", "advice-comment"].includes(name)) {
      await frame.locator("[data-sys=teacher]").click();
      await expect(frame.locator(`#d-teacher [data-do=mn-${name}]`)).toBeVisible();
    }
    await button.click();
  };
  async function go(index: number) {
    const search = frame.getByRole("searchbox", { name: "Pretraži sve alate" });
    if (!await search.isVisible() && await frame.locator(".su-alati").isVisible()) await frame.locator(".su-alati").click();
    await search.fill(String(index));
    await search.press("Enter");
  }
  return { frame, field, click, go };
}

test("incomplete mentoring forms return focus to the field needing correction on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 680 });
  const { frame, field, click, go } = await review(page);
  await go(37);
  await field("mq").selectOption({ index: 1 });
  for (const key of ["mm-first", "mm-to"]) await field(key).selectOption({ index: 2 });
  for (const key of ["mr-first", "mr-to"]) await field(key).selectOption({ index: 3 });
  await click("parts-save");
  await click("method-save");
  await expect(field("level")).toBeFocused();
  await field("level").selectOption("ready");
  await click("method-save");
  await expect(field("review")).toBeFocused();
  await expect(frame.getByText("Prosjek je osam.")).toHaveCount(0);
  await go(38);
  await click("meaning-confirm");
  await expect(field("meaning")).toBeFocused();
  await go(41);
  for (const key of ["topic", "opt-a", "opt-b"]) {
    await click("advice-create");
    await expect(field(key)).toBeFocused();
    await field(key).fill(key === "topic" ? "Dorada" : "Opiši uzorak.");
  }
  await frame.locator('[data-do="mn-advice-create"]').press("Enter");
  await expect(field("opt-b")).toBeFocused();
  await expect(field("opt-a")).toHaveValue("Opiši uzorak.");
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
});

test("changing or cancelling a paragraph selection keeps the assessment tied to its original text", async ({ page }) => {
  const { frame, field, click, go } = await review(page);
  await go(37);
  await field("mq").selectOption({ index: 1 });
  for (const key of ["mm-first", "mm-to"]) await field(key).selectOption({ index: 2 });
  for (const key of ["mr-first", "mr-to"]) await field(key).selectOption({ index: 3 });
  await go(38);
  await go(37);
  await click("parts-save");
  await field("level").selectOption("ready");
  await field("review").fill("Opravdan uzorak.");
  await click("parts");
  await field("mq").selectOption({ index: 2 });
  await click("parts-cancel");
  await expect(field("level")).toHaveValue("ready");
  await expect(field("review")).toHaveValue("Opravdan uzorak.");
  await expect(frame.getByText("Prosjek je osam.")).toHaveCount(0);
  await expect(frame.getByText(/procjena ostaje privatna/)).toBeVisible();
  await click("method-save");
  await expect(frame.getByText("Prosjek je osam.")).toBeVisible();
  await field("after").fill("Privatni osvrt.");
  await go(41);
  await go(37);
  await expect(field("after")).toHaveValue("Privatni osvrt.");
  await click("after");
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
  await click("method-share");
  await expect(page.locator("body")).toHaveAttribute("data-comment", /Opravdan uzorak\.$/);
  await expect(page.locator("body")).not.toHaveAttribute("data-comment", /Privatni osvrt/);
  await click("method-next");
  await expect(field("review")).toHaveValue("");
});

test("a method reply survives preview and tool changes only in its own discussion", async ({ page }) => {
  const { field, click, go } = await review(page);
  const host = page.locator("body");
  await go(37);
  await field("mq").selectOption({ index: 1 });
  for (const key of ["mm-first", "mm-to"]) await field(key).selectOption({ index: 2 });
  for (const key of ["mr-first", "mr-to"]) await field(key).selectOption({ index: 3 });
  await click("parts-save");
  await field("level").selectOption("ready");
  await field("review").fill("Dobra mjera.");
  await click("method-save");
  await click("method-share");
  await expect(host).toHaveAttribute("data-comment", /Dobra mjera/);
  async function discussion(number: number, reply = "") {
    await page.evaluate(({ number, reply }) => {
      const topic = { kind: "method", block: "2", body: document.body.dataset.comment,
        quote: "Mjerenja dvaju uzoraka.", start: 0, number, closed: false,
        replies: reply ? [{ role: "teacher", body: reply }] : [] };
      window.dispatchEvent(new CustomEvent("discussion", {
        detail: { available: true, submitted: false, topics: [topic], rounds: [] },
      }));
    }, { number, reply });
  }
  await discussion(1);
  const answer = field("method-reply");
  await answer.fill("Privatni nacrt odgovora.");
  await click("method-reply");
  await expect(host).toHaveAttribute("data-reply", "Privatni nacrt odgovora.");
  await go(41);
  await go(37);
  await expect(answer).toHaveValue("Privatni nacrt odgovora.");
  await discussion(2);
  await expect(answer).toHaveValue("");
  await answer.fill("Drugi odgovor.");
  await click("method-reply");
  await discussion(2, "Drugi odgovor.");
  await expect(answer).toHaveValue("");
  await discussion(1);
  await expect(answer).toHaveValue("Privatni nacrt odgovora.");
  await answer.fill("Dopunjeni odgovor.");
  await discussion(1, "Privatni nacrt odgovora.");
  await expect(answer).toHaveValue("Dopunjeni odgovor.");
  await expect(host).not.toHaveAttribute("data-notes", /Privatni nacrt odgovora|Dopunjeni odgovor/);
});

test("an unanswered closed round preserves the teacher's private answer and allows a separate example", async ({ page }) => {
  const { frame, field, click, go } = await review(page);
  await go(38);
  await field("meaning").fill("Moje čitanje.");
  await expect(frame.getByText(/Potvrdom spremaš privatno/)).toBeVisible();
  await click("meaning-confirm");
  await click("role");
  await expect(page.locator("body")).toHaveAttribute("data-example", /"tool":"understanding"/);
  await expect(page.locator("body")).not.toHaveAttribute("data-example", /Moje čitanje/);
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
  await click("meaning-invite");
  await expect(page.locator("body")).toHaveAttribute("data-comment", /Što želiš reći/);
  await expect(page.locator("body")).not.toHaveAttribute("data-comment", /Moje čitanje/);
  await page.evaluate(() => {
    const topic = { kind: "understanding", block: "1", body: document.body.dataset.comment,
      quote: "Koji je prosjek?", start: 0, number: 1, replies: [], closed: true };
    window.dispatchEvent(new CustomEvent("discussion", {
      detail: { available: true, submitted: false, topics: [topic], rounds: [] },
    }));
  });
  await click("meaning-next");
  await expect(field("meaning")).toHaveValue("");
  await frame.getByText("Raniji krugovi, 1").click();
  await expect(frame.locator("details").getByText("Moje čitanje.")).toBeVisible();
  await expect(field("meaning")).toHaveCount(1);
});

test("the private interpretation notice keeps the confirmation button still on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 430, height: 900 });
  const { frame, field, go } = await review(page);
  await go(38);
  const confirm = frame.locator('[data-do="mn-meaning-confirm"]');
  await confirm.scrollIntoViewIfNeeded();
  const top = () => confirm.evaluate(async el => {
    await document.fonts.ready;
    return (el as HTMLButtonElement).offsetTop;
  });
  const before = await top();
  await field("meaning").focus();
  await expect(frame.getByText(/Potvrdom spremaš privatno tumačenje/)).toBeVisible();
  expect(await top()).toBe(before);
});

test("submission changes the private interpretation notice in place without saving the draft", async ({ page }) => {
  const { field, go } = await review(page);
  await go(38);
  const input = field("meaning");
  const hint = field("publication-meaning-confirm");
  await input.fill("Moje čitanje teksta.");
  await input.evaluate(el => (el as HTMLTextAreaElement).setSelectionRange(5, 12));
  for (const submitted of [true, false]) {
    await page.evaluate(submitted => window.dispatchEvent(new CustomEvent("discussion", {
      detail: { available: true, submitted, topics: [], rounds: [] },
    })), submitted);
    const status = submitted ? "Slanje je zaključano." : "Dijeliš ga zasebno.";
    await expect(hint).toContainText(status);
    await expect(input).toHaveAttribute("aria-description", "Potvrdom spremaš privatno tumačenje. " + status);
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("Moje čitanje teksta.");
    expect(await input.evaluate(el => (el as HTMLTextAreaElement).selectionStart)).toBe(5);
    expect(await input.evaluate(el => (el as HTMLTextAreaElement).selectionEnd)).toBe(12);
    await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Moje čitanje/);
  }
});

test("a submitted work confirms the private interpretation only after saving and explains why it cannot be sent", async ({ page }) => {
  const { frame, field, click, go } = await review(page);
  await go(38);
  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent("discussion", {
      detail: { available: true, submitted: true, topics: [], rounds: [] },
    }));
  });
  await expect(field("publication-meaning-confirm")).toContainText("Slanje je zaključano.");
  await expect(field("meaning")).not.toBeFocused();
  await field("meaning").fill("Nastavnikovo čitanje.");
  await click("meaning-confirm");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Nastavnikovo čitanje/);
  await expect(frame.getByText(/Rad je predan pa slanje nije dostupno/)).toBeVisible();
  await expect(frame.locator('[data-do="mn-meaning-invite"]')).toHaveCount(0);
  await expect(frame.locator(".d-toast")).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("saved")));
  await expect(frame.locator(".d-toast")).toBeVisible();
  await expect(frame.locator(".d-toast")).toHaveText("Odgovor je spremljen i skriven drugoj strani.");
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
});

test("phones keep the student example in place and expose comment transfer through the teacher menu", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 680 });
  const { frame, field, click, go } = await review(page);
  await go(41);
  await field("topic").fill("Nacrt");
  await field("opt-a").fill("Opiši uzorak.");
  await field("opt-b").fill("Usporedi uzorke.");
  await expect(field("publication-advice-create")).toContainText("potvrdiš slanje");
  await click("advice-create");
  const example = frame.locator(".mn-advice-actions [data-do=mn-role]");
  const menu = frame.locator("[data-sys=teacher]");
  const transfer = frame.locator("#d-teacher [data-do=mn-advice-comment]");
  await expect(frame.locator(".d-content [data-do=mn-advice-comment]")).toHaveCount(0);
  for (const width of [320, 340, 359, 360, 390, 400, 1440]) {
    await page.setViewportSize({ width, height: 680 });
    await expect.poll(() => example.evaluate(async button => {
      await document.fonts.ready;
      const rect = button.getBoundingClientRect();
      const bounds = button.parentElement!.getBoundingClientRect();
      const mobile = window.innerWidth <= 400;
      return (mobile ? rect.left === bounds.left : rect.right === bounds.right) &&
        rect.height >= (window.innerWidth <= 390 ? 44 : 39) && button.scrollWidth <= button.clientWidth;
    }), { message: `Student example at ${width}px` }).toBe(true);
    await menu.click();
    await expect(transfer).toBeVisible();
    await expect(transfer).toHaveAccessibleName("Prenesi oba prijedloga u komentar");
    await expect.poll(() => transfer.evaluate(button => {
      const rect = button.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= window.innerWidth && rect.height >= (window.innerWidth <= 390 ? 44 : 39)
        && button.scrollWidth <= button.clientWidth;
    }), { message: `Menu transfer at ${width}px` }).toBe(true);
    await transfer.press("Escape");
    await expect(menu).toBeFocused();
    await expect(transfer).toBeHidden();
  }
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
  await page.setViewportSize({ width: 400, height: 900 });
  await menu.press("Enter");
  // The window opens with focus inside it; its rows come after the close button and the replay rows, so the transfer is reached by Tab.
  await expect(frame.locator("dialog.su-vise")).toHaveAttribute("open", "");
  for (let step = 0; step < 8 && !(await transfer.evaluate(button => button === document.activeElement)); step++) await page.keyboard.press("Tab");
  await expect(transfer).toBeFocused();
  await transfer.press("Enter");
  await expect(transfer).toBeHidden();
  await expect(page.locator("body")).toHaveAttribute("data-comment", /Usporedi uzorke/);
});

test("advice drafts are local to the paragraph and the student example receives no private proposal", async ({ page }) => {
  const { field, click, go } = await review(page);
  await go(41);
  await field("topic").fill("Prvi nacrt");
  await field("opt-a").fill("Opiši uzorak.");
  await field("advice-new").selectOption({ index: 1 });
  await expect(field("topic")).toHaveValue("");
  await field("topic").fill("Drugi nacrt");
  await field("advice-new").selectOption({ index: 0 });
  await expect(field("topic")).toHaveValue("Prvi nacrt");
  await expect(field("opt-a")).toHaveValue("Opiši uzorak.");
  await field("opt-b").fill("Usporedi uzorke.");
  await click("advice-create");
  await click("role");
  await expect(page.locator("body")).toHaveAttribute("data-example", /"tool":"advice"/);
  await expect(page.locator("body")).not.toHaveAttribute("data-example", /Prvi nacrt/);
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Prvi nacrt/);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Drugi nacrt/);
  await click("advice-new");
  await expect(field("topic")).toHaveValue("");
  await field("advice-new").selectOption({ index: 1 });
  await expect(field("topic")).toHaveValue("Drugi nacrt");
  await click("advice-cancel");
  await click("advice-new");
  await expect(field("topic")).toHaveValue("");
});

test("a long pair of suggestions can be shortened for a comment without changing the saved advice", async ({ page }) => {
  const { field, click, go } = await review(page);
  const host = page.locator("body");
  await go(41);
  await field("topic").fill("Izbor uzorka");
  await field("opt-a").fill("Opiši uzorak. ".repeat(90));
  await field("opt-b").fill("Usporedi uzorke. ".repeat(75));
  await click("advice-create");
  const summary = field("advice-summary");
  await expect(summary).toHaveValue(/^Izbor uzorka\nA\) Opiši uzorak\.[\s\S]+\nB\) Usporedi uzorke\./);
  await click("advice-comment");
  await expect(summary).toBeFocused();
  await expect(host).not.toHaveAttribute("data-comment");
  await summary.fill("   ");
  await click("advice-comment");
  await expect(host).not.toHaveAttribute("data-comment");
  const text = "Sažetak za studenta. 📖 Koji smjer biraš i zašto?";
  await summary.fill(text);
  await click("advice-new");
  await field("advice-new").selectOption({ index: 1 });
  await field("topic").fill("Drugi odlomak");
  await field("opt-a").fill("Druga mogućnost. ".repeat(80));
  await field("opt-b").fill("Ponovi mjerenje. ".repeat(80));
  await click("advice-create");
  await expect(summary).toHaveValue(/^Drugi odlomak/);
  await summary.fill("Drugi sažetak.");
  await field("advice").selectOption({ index: 1 });
  await expect(summary).toHaveValue(text);
  await go(38);
  await go(41);
  await expect(summary).toHaveValue(text);
  await click("advice-comment");
  await expect(host).toHaveAttribute("data-comment", text);
  await expect(host).toHaveAttribute("data-notes", /Opiši uzorak\. Opiši uzorak\./);
  await expect(host).not.toHaveAttribute("data-notes", /Sažetak za studenta/);
});

test("keyboard focus keeps the advice confirmation and its publication notice together on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const { frame, field, go } = await review(page);
  await go(41);
  await field("topic").fill("Nacrt");
  await field("opt-a").fill("Opiši uzorak.");
  await field("opt-b").fill("Dodaj tablicu.");
  const confirm = frame.locator("[data-do=mn-advice-create]");
  await confirm.evaluate(el => el.scrollIntoView({ block: "end" }));
  await field("opt-b").press("Tab");
  await expect(confirm).toBeFocused();
  await expect(confirm).toBeInViewport({ ratio: 0.99 });
  await expect(field("publication-advice-create")).toBeInViewport({ ratio: 0.99, timeout: 1500 });
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
});

test("guide fields and preview checks survive navigation without publishing unfinished text", async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 760 });
  const { frame, field, click, go } = await review(page);
  await go(39);
  await field("group").fill("Seminar");
  await field("guide-title").fill("Uputa za grupu");
  await field("steps").fill("Provjeri izvore.");
  const preview = frame.locator("#mn-preview");
  const check = preview.getByRole("checkbox");
  await check.check();
  await field("guide-body").fill("Provjeri citate.");
  await expect(check).toBeChecked();
  await go(38);
  await go(39);
  await expect(field("guide-title")).toHaveValue("Uputa za grupu");
  await expect(preview).toContainText("Provjeri citate.");
  await expect(check).toBeChecked();
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Provjeri citate/);
  await field("steps").fill("Uredi popis literature.");
  await expect(check).not.toBeChecked();
  await click("guide-draft");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Provjeri citate/);
  await click("guide-share");
  await expect(field("guide-title")).toHaveValue("");
  await expect(page.locator("body")).not.toHaveAttribute("data-comment");
});

test("agreement drafts stay with the selected paragraph until proposed or cancelled", async ({ page }) => {
  const { field, click, go } = await review(page);
  await go(42);
  await field("promised").fill("Prva dorada");
  await field("new-agreement").selectOption({ index: 1 });
  await expect(field("promised")).toHaveValue("");
  await field("promised").fill("Druga dorada");
  await field("new-agreement").selectOption({ index: 0 });
  await expect(field("promised")).toHaveValue("Prva dorada");
  await click("proposal");
  await expect(page.locator("body")).toHaveAttribute("data-notes", /Prva dorada/);
  await expect(page.locator("body")).not.toHaveAttribute("data-notes", /Druga dorada/);
  await click("new-proposal");
  await expect(field("promised")).toHaveValue("");
  await field("new-agreement").selectOption({ index: 1 });
  await expect(field("promised")).toHaveValue("Druga dorada");
  await click("cancel-proposal");
  await click("new-proposal");
  await expect(field("promised")).toHaveValue("");
});
