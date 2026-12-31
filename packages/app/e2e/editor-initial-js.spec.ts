// IDE-B6: initial same-origin JavaScript response bodies of the student work in a cold browser.
// The last 15 green main builds through CI run 52435869982 peaked at 2,522,900 encoded
// and 8,445,301 decoded bytes. Allow about 3% growth, below the last 140 KB jump.
// No interaction, inline scripts, response headers, resource names or student content in the report.
import { writeFileSync } from "node:fs";

import { expect, test, type Response } from "@playwright/test";

import { ASSIGNMENT_ID } from "./a11y/fake-server";
import type { Screen } from "./a11y/screens";
import { otvori } from "./viz/otvori";

const WORK: Screen = { name: "student: rad", path: `/student/radni-prostor/${ASSIGNMENT_ID}`, role: "student" };
type Totals = { responses: number; encodedBytes: number; decodedBytes: number; missingSizes: number };
type Probe = Window & { readInitialJs: () => Totals };

test.use({ viewport: { width: 1440, height: 900 } });

test("IDE-B6: initial JavaScript bytes of the student editor", async ({ page }) => {
  // Observe from document start. A live observer also sees resources beyond the browser's
  // default Resource Timing buffer. Drain queued entries at the same instant as the snapshot.
  await page.addInitScript(() => {
    const totals = { responses: 0, encodedBytes: 0, decodedBytes: 0, missingSizes: 0 };
    const count = (entries: PerformanceEntry[]) => {
      for (const entry of entries) {
        const url = new URL(entry.name);
        if (url.origin !== location.origin || !/\.m?js$/i.test(url.pathname)) continue;
        const { responseStart, encodedBodySize, decodedBodySize } = entry as PerformanceResourceTiming;
        // A cancelled speculative request that never got a response contributes no body.
        if (responseStart === 0 && encodedBodySize === 0 && decodedBodySize === 0) continue;
        totals.responses += 1;
        if (!(encodedBodySize > 0 && decodedBodySize > 0)) {
          totals.missingSizes += 1;
          continue;
        }
        totals.encodedBytes += encodedBodySize;
        totals.decodedBytes += decodedBodySize;
      }
    };
    const observer = new PerformanceObserver((list) => count(list.getEntries()));
    observer.observe({ type: "resource", buffered: true });
    (window as unknown as Probe).readInitialJs = () => {
      count(observer.takeRecords());
      observer.disconnect();
      return totals;
    };
  });

  // Check shipped code, not just the absence of the dialog in the DOM. Keep
  // response bodies out of the report and inspect them only after the snapshot.
  const scripts: Response[] = [];
  const collect = (response: Response) => {
    const url = new URL(response.url());
    if (response.ok() && url.origin === new URL(page.url()).origin && /\.m?js$/i.test(url.pathname)) scripts.push(response);
  };
  page.on("response", collect);
  // The shared fixture waits for network idle and the loading screen to disappear.
  await otvori(page, WORK, "puno");
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toBeVisible({ timeout: 20_000 });
  const totals = await page.evaluate(() => (window as unknown as Probe).readInitialJs());
  page.off("response", collect);
  // For scripts/pocetni-js: which chunks were loaded.
  const list = process.env.DUCTURA_INITIAL_JS_LIST;
  if (list) writeFileSync(list, JSON.stringify(scripts.map((script) => new URL(script.url()).pathname)));
  expect(totals.responses).toBeGreaterThan(0);
  expect(totals.missingSizes).toBe(0);
  expect(totals.encodedBytes).toBeGreaterThan(0);
  expect(totals.decodedBytes).toBeGreaterThan(0);
  const sha = process.env.GITHUB_SHA ?? "";
  console.log("IDE-B6", JSON.stringify({ sha: /^[a-f0-9]{40}$/i.test(sha) ? sha : "local", ...totals }));
  expect(totals.encodedBytes, "initial editor JS, encoded bytes").toBeLessThanOrEqual(2_600_000);
  expect(totals.decodedBytes, "initial editor JS, decoded bytes").toBeLessThanOrEqual(8_700_000);
  let entry = false;
  let conversation = false;
  for (const script of scripts) {
    const bytes = await script.body();
    entry ||= bytes.includes("assistant-chat");
    conversation ||= bytes.includes("data-purpose-picker");
  }
  expect(entry, "the assistant entry is present").toBe(true);
  expect(conversation, "the assistant conversation waits for its dialog").toBe(false);
});
