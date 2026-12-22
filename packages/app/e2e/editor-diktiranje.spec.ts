// DIKTAT-GOVOR-WEB-LOGIKA: dictation through our own server. Chromium plays an invented tone as the microphone; the
// server's answer is invented too. The microphone must be off after a stop, a lost connection and leaving the work.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { clickBarTool } from "./fixtures/bar-tool";
import { skipGuide } from "./fixtures/guide";
import { me } from "./fixtures/me";
import { expect, test, type Page } from "./fixtures/test";

const ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4f";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d3f";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;
const RATE = 16_000;

/** Three seconds of a tone and two of silence, as a WAV file the browser plays over and over. */
function toneFile(): string {
  const samples = RATE * 5;
  const wav = Buffer.alloc(44 + samples * 2);
  wav.write("RIFF", 0, "latin1");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8, "latin1");
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36, "latin1");
  wav.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < RATE * 3; i += 1) wav.writeInt16LE(Math.round(12_000 * Math.sin((2 * Math.PI * 300 * i) / RATE)), 44 + i * 2);
  const path = join(tmpdir(), `ductura-diktiranje-${process.pid}.wav`);
  writeFileSync(path, wav);
  return path;
}

test.use({
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${toneFile()}`] },
});

/** The tracks of every microphone the page opened, still live. */
const liveMicrophones = (page: Page) => page.evaluate(() =>
  ((window as unknown as { opened?: MediaStream[] }).opened ?? []).flatMap((stream) => stream.getTracks()).filter((track) => track.readyState === "live").length);

async function open(page: Page, dictation: { status: number; body: unknown }) {
  const pieces: number[] = [];
  await page.addInitScript(() => {
    const opened: MediaStream[] = [];
    (window as unknown as { opened: MediaStream[] }).opened = opened;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (wanted) => {
      const stream = await original(wanted);
      opened.push(stream);
      return stream;
    };
  });
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "c".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o gradskim vrtovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.route("**/api/v1/works/*/dictation", (route) => {
    const { audioBase64 } = route.request().postDataJSON() as { audioBase64: string };
    const audio = Buffer.from(audioBase64, "base64");
    // The page's own question whether dictation is on: a body without a WAV header.
    if (audio.toString("latin1", 0, 4) !== "RIFF" && dictation.status === 200) {
      return route.fulfill({ status: 422, json: { error: "invalid_input", code: "invalid_input", messageKey: "errors.invalidInput", status: 422, requestId: "00000000-0000-4000-8000-000000000000" } });
    }
    if (dictation.status === 200) pieces.push((audio.length - 44) / 2 / RATE);
    return route.fulfill({ status: dictation.status, json: dictation.body });
  });
  const asked = page.waitForResponse("**/api/v1/works/*/dictation");
  await page.goto(PATH);
  const editor = page.locator('.ProseMirror[contenteditable="true"]').first();
  await expect(editor).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
  await asked;
  await editor.focus();
  await page.keyboard.press("Control+End");
  return { editor, pieces };
}

const heard = { status: 200, body: { text: "Izgovorena ogledna rečenica." } };
const off = { status: 503, body: { error: "unavailable", code: "unavailable", messageKey: "errors.unavailable", status: 503, requestId: "00000000-0000-4000-8000-000000000000" } };
const notice = (page: Page) => page.getByText("Diktiranje je uključeno.", { exact: true });
const item = (page: Page) => page.getByRole("menuitem", { name: /^Diktiraj/u });

async function startDictating(page: Page) {
  await clickBarTool(page, "convert", /^Uredi$/u);
  await item(page).click();
  await expect(notice(page)).toBeVisible();
  expect(await liveMicrophones(page)).toBe(1);
}

test("what is said goes to our server in short pieces and into the text at the cursor; Zaustavi turns the microphone off", async ({ page }) => {
  const { editor, pieces } = await open(page, heard);
  await startDictating(page);
  await expect(editor).toContainText("Izgovorena ogledna rečenica.", { timeout: 20_000 });
  for (const seconds of pieces) {
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(16);
  }
  await notice(page).locator("xpath=ancestor::div[1]").getByRole("button", { name: "Zaustavi" }).click();
  await expect(notice(page)).toBeHidden();
  expect(await liveMicrophones(page)).toBe(0);
});

test("there is no Diktiraj while the server says dictation is not available, and the microphone is never asked for", async ({ page }) => {
  await open(page, off);
  await clickBarTool(page, "convert", /^Uredi$/u);
  await expect(page.getByRole("menuitem", { name: /^Zapis nastanka|^Sljedeća promjena/u }).first()).toBeVisible();
  await expect(item(page)).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { opened: MediaStream[] }).opened.length)).toBe(0);
});

test("a lost connection turns the microphone off", async ({ page, context }) => {
  await open(page, heard);
  await startDictating(page);
  await context.setOffline(true);
  await expect(notice(page)).toBeHidden();
  expect(await liveMicrophones(page)).toBe(0);
  await expect(page.getByText(/Veza je prekinuta, pa je mikrofon isključen/u).first()).toBeVisible();
});
