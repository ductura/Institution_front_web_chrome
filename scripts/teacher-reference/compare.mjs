import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { headerCss } from "./replay-header.mjs";
import { adapt as assessment } from "./assessment.mjs";
import { adapt as defence } from "./defence.mjs";
import { adapt as mentoring } from "./mentoring.mjs";
import { adapt as passport } from "./passport.mjs";
import { adapt as science } from "./science.mjs";
import { adapt as voice } from "./voice.mjs";

function home() {
  const text = document.querySelector(".d-local span")?.lastChild;
  if (text?.data?.trim() === "Ogledni rad ostaje u ovom pregledniku.") {
    text.data = " Pregled rada · bilješke su privatne.";
  }
}

const changes = new Map([
  [7, home], [13, assessment], [23, assessment], [16, voice],
  [34, science], [48, science], [60, passport],
  ...[14, 21, 22, 25, 55, 56, 57].map(n => [n, defence]),
  ...[37, 38, 41].map(n => [n, mentoring]),
]);

// Only these reviewed steps have approved submission-specific content.
// A new discrepancy elsewhere must fail, even in a tool with an adapter.
const both = "13-2 13-4 14-2 16-2 21-2 22-1 23-1 23-2 25-1 34-1 34-2 37-3 38-1 38-2 41-2 48-2 55-2 60-1 60-2 60-3 60-4";
const desktop = "7-4 13-1 16-1 37-2 41-1 55-1 56-1 56-2 57-1 57-2";

function restore({ html, state, pointer }) {
  const root = document.querySelector("section.d30");
  root.outerHTML = html;
  // HTML serialization omits the bitmap of the ZIP's idle audio meter.
  const meter = document.querySelector(".d30 #dcLevel")?.getContext("2d");
  if (meter) {
    meter.fillStyle = "#bfa984";
    meter.globalAlpha = 0.45;
    for (let i = 0; i < 52; i++) meter.fillRect(i * 10 + 2, 29, 5, 4);
  }
  const elements = document.querySelectorAll("section.d30 *");
  for (const { index, focus, top, left, value, checked } of state) {
    const el = elements[index];
    if (value !== undefined) el.value = value;
    if (checked !== undefined) el.checked = checked;
    if (focus && !pointer) el.focus({ preventScroll: true });
    el.scrollTo(left, top);
  }
}

// Replay the ZIP in isolation. First require a byte-identical unmodified
// replay for every changed pair. Already identical pairs use their raw hashes.
export async function compareReference(page, out, capture, sha) {
  const read = file => readFileSync(resolve(out, file));
  const { results, errors } = JSON.parse(read("steps.json"));
  assert.deepEqual(errors, []);
  const width = page.viewportSize().width;
  assert([400, 1440].includes(width));
  const reviewed = new Set((width === 400 ? both : both + " " + desktop).split(" "));
  const rows = [];
  for (const { n, j, status, app, zip, endApp, endZip, withReplay } of results) {
    if (!["equal", "different"].includes(status)) continue;
    const name = n + "-" + j;
    const row = { n, j, raw: status, actual: endApp || app, expected: endZip || zip };
    const stem = name + (endApp ? "-end" : "");
    assert.equal(row.actual, sha(read(stem + "-app.png")));
    assert.equal(row.expected, sha(read(stem + "-zip.png")));
    if (withReplay) {
      assert(![13,26].includes(n) && name!=="7-3" && name!=="58-5");
      assert.equal(withReplay, sha(read(stem + "-with-replay.png")));
      row.expected = withReplay;
    }
    if (row.actual !== row.expected) {
      assert(reviewed.has(name), "New ZIP discrepancy " + name);
      const copy = JSON.parse(read(name + "-reference.json"));
      assert.equal(copy.actual, sha(read(name + "-neutral-app.png")));
      assert.equal(copy.original, sha(read(name + "-neutral-zip.png")));
      await page.reload();
      if (withReplay) await page.addStyleTag({ content: headerCss });
      await page.locator('[data-studio="home"]').first().click();
      await page.mouse.click(0, 0);
      // Preserve pointer focus on the returned title, selected radio and export
      // button. Calling focus() first would give them a keyboard focus ring.
      const pointer = {
        "7-4": "#d30-title",
        "23-1": 'input[name="as-rating"]:checked',
        "60-4": '.wt-band [data-do="export"]',
      }[name];
      await page.evaluate(restore, { ...copy, pointer });
      if (pointer) await page.locator(pointer).click();
      await page.mouse.move(0, 0);
      const replay = await capture(page, page, name + "-replay");
      row.reproduced = replay === copy.original;
      row.actual = copy.actual;
      const adapt = changes.get(n);
      assert(adapt);
      await page.evaluate(adapt, { n, j, code: copy.code });
      row.expected = await capture(page, page, name + "-submitted");
      console.log(name, row.reproduced ? "replayed" : "replay failed", row.actual === row.expected ? "equal" : "different");
    }
    row.equal = row.reproduced !== false && row.actual === row.expected;
    rows.push(row);
  }
  writeFileSync(resolve(out, "submitted.json"), JSON.stringify(rows, null, 2));
  console.log("Submitted reference", rows.filter(row => row.equal).length, "/", rows.length);
  assert.equal(results.length, 159);
  assert.equal(new Set(rows.map(row => row.n + "-" + row.j)).size, 141);
  assert.deepEqual(rows.filter(row => !row.equal).map(row => [row.n, row.j]), []);
}
