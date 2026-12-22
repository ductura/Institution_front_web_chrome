// ED-CIJELI: the foot of the left rail ("... od ... riječi", prototype `.rfoot`) is the last row of the rail column
// and never lies over the sections: the scrolling part ends where the foot begins, also when it is scrolled to its end
// on a short window. Invented assignment, invented server.
import { skipGuide } from "./fixtures/guide";
import { expect, test, type Page } from "./fixtures/test";
import { me } from "./fixtures/me";

const ID = "4d5e6f7a-8b9c-4dad-9e1f-2a3b4c5d6e82";
const COURSE = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d82";
const PATH = `/aplikacija/student/radni-prostor/${ID}`;

async function open(page: Page) {
  await page.route("**/api/v1/me", (route) => route.fulfill({
    json: me({ roles: ["student"], institution: { displayName: "Ogledni fakultet" }, journalScope: "e".repeat(64), sessionTag: "f".repeat(64) }),
  }));
  await page.route("**/api/v1/student/assignments", (route) => route.fulfill({
    json: { courses: [{ id: COURSE, name: "Ogledni kolegij", assignments: [
      { id: ID, title: "Ogledni seminar o starim mlinovima", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false },
    ] }] },
  }));
  await page.route("**/api/v1/student/assignment-work", (route) => route.fulfill({
    json: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }));
  await page.goto(PATH);
  await expect(page.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({ timeout: 20_000 });
  await skipGuide(page);
}

for (const height of [900, 560]) {
  test(`the rail foot does not cover the sections at 1440 x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height });
    await open(page);
    const rail = page.locator('aside[aria-label="Struktura rada"]');
    const foot = rail.locator("[data-rail-foot]");
    const scroll = rail.locator("[data-rail-scroll]");
    await expect(foot).toBeVisible();
    await expect(scroll).toBeVisible();
    await expect(foot).toContainText("riječi");

    // Open every section so that the scrolling part has something to scroll.
    const closed = rail.locator("[data-rail-sections] > details:not([open]) > summary");
    for (let left = await closed.count(); left > 0; left = await closed.count()) {
      await closed.first().click();
      await expect(closed).toHaveCount(left - 1);
    }
    await scroll.evaluate((element) => { element.scrollTop = element.scrollHeight; });

    const boxes = await page.evaluate(() => {
      const rect = (element: Element | null) => { const r = element?.getBoundingClientRect(); return r ? { top: r.top, bottom: r.bottom } : null; };
      const root = document.querySelector('aside[aria-label="Struktura rada"]')!;
      const scrollEl = root.querySelector("[data-rail-scroll]")!;
      return {
        foot: rect(root.querySelector("[data-rail-foot]")),
        scroll: rect(scrollEl),
        last: rect(scrollEl.lastElementChild),
        aside: rect(root),
      };
    });
    // The scrolling part ends at the foot (a pixel for the border), the last section ends there too, and the
    // foot is inside the rail.
    expect(boxes.scroll!.bottom).toBeLessThanOrEqual(boxes.foot!.top + 1);
    expect(boxes.last!.bottom).toBeLessThanOrEqual(boxes.foot!.top + 1);
    expect(boxes.foot!.bottom).toBeLessThanOrEqual(boxes.aside!.bottom + 1);
    expect(boxes.foot!.top).toBeGreaterThanOrEqual(boxes.aside!.top);
  });
}

// The sample's #left keeps padding-inline clamp(14px, 1.35vw, 25px) at every width where it is a column: no section, rule or
// control runs into the divider, whatever the rail's width (1250 px: the rail is its 236 px minimum).
for (const width of [1250, 1440]) {
  test(`every part of the rail keeps the sample's inset at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page);
    const rail = page.locator('aside[aria-label="Struktura rada"]');
    await expect(rail.locator("[data-rail-scroll]")).toBeVisible();
    const closed = rail.locator("[data-rail-sections] > details:not([open]) > summary");
    for (let left = await closed.count(); left > 0; left = await closed.count()) {
      await closed.first().click();
      await expect(closed).toHaveCount(left - 1);
    }
    const edges = await page.evaluate(() => {
      const root = document.querySelector('aside[aria-label="Struktura rada"]')!;
      const scroll = root.querySelector<HTMLElement>("[data-rail-scroll]")!;
      const box = scroll.getBoundingClientRect();
      const pad = parseFloat(getComputedStyle(scroll).paddingRight);
      let right = 0;
      let left = Infinity;
      for (const element of scroll.querySelectorAll("*")) {
        const r = element.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        // The date field's native input (packages/ui NativeInputs .carrier) is never drawn: opacity 0, clipped to nothing.
        if (getComputedStyle(element).opacity === "0" && getComputedStyle(element).clipPath === "inset(50%)") continue;
        right = Math.max(right, r.right);
        left = Math.min(left, r.left);
      }
      return { pad, boxRight: box.right, boxLeft: box.left, right, left, sample: Math.min(25, Math.max(14, 0.0135 * window.innerWidth)) };
    });
    expect(edges.pad).toBeCloseTo(edges.sample, 0);
    expect(edges.right).toBeLessThanOrEqual(edges.boxRight - edges.pad + 1.02);
    expect(edges.left).toBeGreaterThanOrEqual(edges.boxLeft + edges.pad - 1.02);
  });
}
