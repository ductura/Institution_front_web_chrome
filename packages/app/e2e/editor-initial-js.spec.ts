// IDE-B6: initial same-origin JavaScript response bodies of the student work in a cold browser.
// Use the production app shard logs of green main runs to establish a baseline before setting a budget.
// No interaction, inline scripts, response headers, resource names or student content in the report.
import { expect, test } from "@playwright/test";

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

  // The shared fixture waits for network idle and the loading screen to disappear.
  await otvori(page, WORK, "puno");
  await expect(page.locator('.ProseMirror[contenteditable="true"]')).toBeVisible({ timeout: 20_000 });
  const totals = await page.evaluate(() => (window as unknown as Probe).readInitialJs());
  expect(totals.responses).toBeGreaterThan(0);
  expect(totals.missingSizes).toBe(0);
  expect(totals.encodedBytes).toBeGreaterThan(0);
  expect(totals.decodedBytes).toBeGreaterThan(0);
  const sha = process.env.GITHUB_SHA ?? "";
  console.log("IDE-B6", JSON.stringify({ sha: /^[a-f0-9]{40}$/i.test(sha) ? sha : "local", ...totals }));
});
