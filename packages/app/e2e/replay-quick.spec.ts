import type { Locator } from "@playwright/test";
import { test, expect } from "./fixtures/test";
import { annotatedReplay, interruptedReplay, serveReplay } from "./fixtures/replay-annotations";

test.use({ hasTouch: true });

for (const role of ["student", "teacher"] as const) {
  test(role + " pauses and resumes a quick review, then continues and reopens the whole work", async ({ page }) => {
    const { path } = await serveReplay(page, role, await annotatedReplay());
    const mobile = role === "student";
    await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.goto(path);

    const press = (control: Locator) => mobile ? control.tap() : control.click();
    const button = (name: string) => page.getByRole("button", { name, exact: true });
    const player = page.locator("[data-rp-window]");
    const play = player.locator("[data-play]");
    const close = player.getByRole("button", { name: "Natrag na reprodukciju rada", exact: true });
    const resumeFull = player.getByRole("button", { name: "Nastavi cijeli rad", exact: true });
    const whole = async () => {
      await expect(player).toBeVisible();
      await expect(resumeFull).toBeHidden();
      await expect(player).not.toContainText("Brzi pregled");
      await expect(player.getByLabel("Položaj u zapisu")).toHaveAttribute("max", "5");
    };

    const group = page.getByRole("group", { name: "Brzi pregled", exact: true });
    await expect(group.getByText("Ukratko", { exact: true })).toBeVisible();
    for (const name of ["30 s", "2 min", "10 min"]) {
      await expect(button(name)).toBeVisible();
    }
    const choices = group.getByRole("button");
    const boxes = await choices.evaluateAll(buttons => buttons.map(b => b.getBoundingClientRect()));
    expect(boxes).toHaveLength(3);
    expect(new Set(boxes.map(b => Math.round(b.top))).size).toBe(1);
    expect(boxes.every(b => b.height >= 44 && b.left >= 0 && b.right <= (mobile ? 390 : 1440))).toBe(true);
    await press(button("30 s"));
    await expect(player).toBeVisible();
    await expect(player).toContainText("Brzi pregled");
    await expect(player.getByText("30 s", { exact: true })).toBeVisible();
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await press(play);
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expect(resumeFull).toBeVisible();
    await expect.poll(() => player.evaluate(el => el.scrollWidth - el.clientWidth)).toBe(0);
    await press(play);
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await press(resumeFull);
    await whole();
    await press(close);
    await expect(player).toBeHidden();

    // Closing during a quick review must also clear the duration constraint.
    await press(button("2 min"));
    await expect(player.getByText("2 min", { exact: true })).toBeVisible();
    await expect(resumeFull).toBeVisible();
    await press(close);
    await expect(player).toBeHidden();
    await press(button("Reproduciraj cijeli rad"));
    await whole();
    await press(close);
    await expect(player).toBeHidden();
    await press(button("10 min"));
    await expect(player.getByText("10 min", { exact: true })).toBeVisible();
    await expect(resumeFull).toBeVisible();
    await player.getByLabel("Položaj u zapisu").press("End");
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await press(play);
    await expect(player.getByLabel("Položaj u zapisu")).toHaveValue("1");
    await press(resumeFull);
    await whole();
  });
}

test("short quick review ends on the last verified change without modifying normal speed", async ({ page }) => {
  const { path } = await serveReplay(page, "teacher", await annotatedReplay());
  await page.goto(path);
  const player = page.locator("[data-rp-window]");
  const play = player.locator("[data-play]");
  const slider = player.getByLabel("Položaj u zapisu");
  const speed = player.getByRole("button", { name: /^Brzina .+ puta$/ });
  await page.getByRole("button", { name: "30 s", exact: true }).click();
  await expect(speed).toHaveText("1×");
  await expect(play).toHaveAttribute("aria-pressed", "true");
  await expect(slider).toHaveValue("5", { timeout: 12000 });
  await expect(play).toHaveAttribute("aria-pressed", "false");
  await player.getByRole("button", { name: "Nastavi cijeli rad" }).click();
  await expect(slider).toHaveValue("5");
  await expect(speed).toHaveText("2×");
});

for (const role of ["student", "teacher"] as const) {
  test(role + " plays and pauses captioned review without motion and announces each caption", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    await page.clock.install();
    const { path } = await serveReplay(page, role, interruptedReplay("KRAJ "));
    await page.goto(path);
    await page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" }).click();
    const details = page.locator("#rp-details > details");
    await details.locator(":scope > summary").click();
    await details.locator("summary").filter({ hasText: "Kontrole i napomene" }).click();
    await details.getByRole("button", { name: "Pregled s titlovima", exact: true }).click();

    const player = page.locator("[data-rp-window]");
    const play = player.locator("[data-play]");
    const slider = player.getByLabel("Položaj u zapisu");
    const caption = player.locator("[data-review-caption]");
    const status = player.getByRole("status").filter({ hasText: /Promjena \d+ od 3/ });
    await expect(caption).toHaveAttribute("aria-hidden", "true");
    const estimate = player.getByText("Oko 12 s pri 1×, bez stanki.", { exact: true });
    await expect(estimate).toBeVisible();
    await expect(status).toHaveAttribute("aria-live", "polite");
    const expectFrame = async (step: number, words: string | RegExp) => {
      await expect(slider).toHaveValue(String(step));
      await expect(caption).toBeVisible();
      await expect(caption).toContainText(words);
      await expect(status).toHaveText(`Promjena ${step} od 3 ${await caption.textContent()}`);
      expect(await player.evaluate(element =>
        element.getAnimations({ subtree: true }).some(animation => animation.playState === "running"))).toBe(false);
    };

    // The verified record begins late, then has a second break before step 2.
    await expectFrame(1, "Praznina u zapisu");
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await play.click();
    await expect(play).toHaveAttribute("aria-pressed", "true");
    await page.clock.fastForward(4000);
    await expectFrame(2, "Praznina u zapisu");
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await page.clock.fastForward(8000);
    await expectFrame(2, "Praznina u zapisu");

    await play.click();
    await page.clock.fastForward(4000);
    await expectFrame(3, "Sesija 2");
    await expect(caption).not.toContainText("Praznina u zapisu");
    await page.clock.fastForward(4000);
    await expect(play).toHaveAttribute("aria-pressed", "false");
    await expectFrame(3, "Sesija 2");

    // The script-driven glide only runs on the inline lane. Check for its
    // transient clipping while the same recorded session plays in that view.
    await player.getByRole("button", { name: "Natrag na reprodukciju rada", exact: true }).click();
    await expect(player).toBeHidden();
    const playSession = details.getByRole("button", { name: "Reproduciraj samo sesiju 2", exact: true });
    await playSession.click();
    const lane = details.locator('[data-lane][data-first="2"]');
    await expect(lane).toHaveAttribute("data-step", "2");
    const glide = await lane.locator("[data-written]").evaluateHandle(written => {
      const state = { seen: false, stop: () => observer.disconnect() };
      const observer = new MutationObserver(records => {
        state.seen ||= records.some(record => record.oldValue?.includes("clip-path: inset")) ||
          (written.getAttribute("style")?.includes("clip-path: inset") ?? false);
      });
      observer.observe(written, { attributes: true, attributeFilter: ["style"], attributeOldValue: true });
      return state;
    });
    await playSession.click();
    await page.clock.fastForward(500);
    await expect(lane).toHaveAttribute("data-step", "3");
    expect(await glide.evaluate(state => { state.stop(); return state.seen; })).toBe(false);
    await glide.dispose();
  });

  test(role + " steps through changes by keyboard without animation and receives a live announcement", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(role === "student" ? { width: 390, height: 844 } : { width: 1440, height: 900 });
    const { path } = await serveReplay(page, role, await annotatedReplay());
    await page.goto(path + "?promjena=2");
    const player = page.locator("[data-rp-window]");
    const slider = player.getByLabel("Položaj u zapisu");
    const status = player.getByRole("status").filter({ hasText: /Promjena \d+ od 5/ });
    await expect(slider).toHaveValue("2");
    await expect(status).toHaveAttribute("aria-live", "polite");
    await slider.focus();
    for (const [key, step] of [["ArrowRight", 3], ["ArrowLeft", 2], ["End", 5], ["Home", 1]] as const) {
      await page.keyboard.press(key);
      await expect(slider).toBeFocused();
      await expect(slider).toHaveValue(String(step));
      await expect(status).toContainText("Promjena " + step + " od 5");
      await expect(player.locator("[data-play]")).toHaveAttribute("aria-pressed", "false");
      const moving = await player.evaluate(element =>
        element.getAnimations({ subtree: true }).filter(a => a.playState === "running").map(a => a.id));
      expect(moving).toEqual([]);
    }
  });
}

const moment = (n: number) => "00000000-0000-4000-8000-0000000000d" + n;
const comment = (n: number, position: number, authorRole: "teacher" | "student", revision: number) => ({
  threadId: moment(1), commentId: moment(n), position, authorRole, isOwn: false, body: "Ogledni komentar.", anchor: null,
  state: "open", revision, createdWindow: "2026-12-09T10:00:00.000Z", deletedWindow: null,
});

for (const served of [true, false]) {
  test("teacher's captioned review " + (served ? "titles the replies and declarations the server places" : "goes on without the places the server does not give"), async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    const { path } = await serveReplay(page, "teacher", await annotatedReplay(), "valid", [],
      [comment(2, 1, "teacher", 1), comment(3, 2, "student", 1)]);
    let asked = 0;
    await page.route("**/api/v1/works/*/replay-moments", r => {
      asked++;
      return served ? r.fulfill({ json: {
        comments: [{ threadId: moment(1), commentId: moment(2), revision: 1 }, { threadId: moment(1), commentId: moment(3), revision: 2 }],
        declarations: [{ attempt: 1, revision: 3 }],
      } }) : r.fulfill({ status: 404, json: { error: "not_found" } });
    });
    await page.goto(path);
    await page.locator("[data-session-panel]").getByRole("button", { name: "Istraži promjene" }).click();
    const details = page.locator("#rp-details > details");
    await details.locator(":scope > summary").click();
    await details.locator("summary").filter({ hasText: "Kontrole i napomene" }).click();
    await details.getByRole("button", { name: "Pregled s titlovima", exact: true }).click();
    const player = page.locator("[data-rp-window]");
    const caption = player.locator("[data-review-caption]");
    const slider = player.getByLabel("Položaj u zapisu");
    const at = async (step: number) => {
      await slider.fill(String(step));
      await expect(caption).toBeVisible();
      return caption;
    };
    await expect.poll(() => asked).toBeGreaterThan(0);
    const reply = "Uz ovu verziju rada student je odgovorio na komentar.";
    const declared = "potvrđena je izjava o uporabi umjetne inteligencije";
    await expect(await at(1)).toContainText("Uz ovu verziju rada nastavnik je otvorio komentar.");
    if (served) {
      await expect(await at(3)).toContainText(reply);
      await expect(await at(5)).toContainText(declared);
    } else {
      // As before: the thread stands where it was written, its reply and no declaration have a title of their own.
      await expect(await at(3)).not.toContainText("komentar");
      await expect(await at(5)).not.toContainText(declared);
    }
  });
}

test("the student's captioned review does not ask for the places of comments and declarations", async ({ page }) => {
  const { path } = await serveReplay(page, "student", await annotatedReplay());
  let asked = 0;
  await page.route("**/api/v1/works/*/replay-moments", r => { asked++; return r.abort(); });
  await page.goto(path);
  const comments = page.waitForRequest("**/api/v1/comments/list");
  await page.getByRole("button", { name: "30 s", exact: true }).click();
  await comments;
  await expect(page.locator("[data-rp-window]")).toBeVisible();
  expect(asked).toBe(0);
});
