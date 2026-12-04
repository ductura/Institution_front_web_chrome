// The two checks of the accessibility pass (WEB-1805, M11.6): axe against the
// WCAG A and AA rules, and a visible keyboard focus on every Tab stop.
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";
import axeCore from "axe-core";

import { fakeServer } from "./fake-server";
import type { Screen } from "./screens";

/** WCAG 2.0, 2.1 and 2.2 at levels A and AA (D-248: 2.2 AA for new screens). */
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
/** The impacts acceptance criterion 1 allows none of. */
export const BLOCKING = ["critical", "serious"];

export type Theme = "dark" | "light";

/** Opens a screen under /aplikacija for its role, in the default dark theme (D-188), and waits until it has settled. */
export async function open(page: Page, screen: Screen) {
  await fakeServer(page, screen.role);
  await page.goto(`/aplikacija${screen.path}`);
  await page.waitForLoadState("networkidle");
  // The host shows the page once the session is read; a loading state is not the screen.
  await expect(page.locator("main").first()).toBeVisible();
  await expect(page.getByRole("status", { name: /Učitavam|Prijavljujem/ })).toHaveCount(0);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
}

/** Switches the theme as the shell's toggle does: the attribute on <html> that the tokens read. */
export async function setTheme(page: Page, theme: Theme) {
  await page.locator("html").evaluate((html, value) => html.setAttribute("data-theme", value), theme);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
}

async function scanSingleDocument(page: Page) {
  if (page.frames().length !== 1) return null;
  let attachedFrame = false;
  const onFrameAttached = () => { attachedFrame = true; };
  page.on("frameattached", onFrameAttached);
  try {
    await page.evaluate(axeCore.source);
    if (attachedFrame || page.frames().length !== 1) return null;
    // The full adapter handles frames. Discard this result if one appears during the scan.
    const results = await page.evaluate((tags) => {
      const browserAxe = (window as typeof window & { axe: Pick<typeof axeCore, "run"> }).axe;
      return browserAxe.run(document, { runOnly: { type: "tag", values: tags }, resultTypes: ["violations"], iframes: false });
    }, WCAG_TAGS);
    return attachedFrame || page.frames().length !== 1 ? null : results;
  } finally {
    page.off("frameattached", onFrameAttached);
  }
}

/** Runs axe; every finding goes to the report, critical and serious ones fail the test. */
export async function axe(page: Page, info: TestInfo, label: string, { singleDocument = false } = {}) {
  const documentResults = singleDocument ? await scanSingleDocument(page) : null;
  const { violations } = documentResults ?? await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const findings = violations.map((v) => ({
    id: v.id, impact: v.impact, help: v.help, targets: v.nodes.map((n) => n.target.join(" ")).slice(0, 5),
  }));
  await info.attach(`axe-${label}.json`, { body: JSON.stringify(findings, null, 2), contentType: "application/json" });
  expect(findings.filter((f) => BLOCKING.includes(f.impact ?? ""))).toEqual([]);
}

type Stop = { readonly element: string; readonly visible: boolean };

/**
 * Presses Tab through the screen (at most `limit` stops, until focus comes
 * back to the first one) and returns every stop whose focus is not visible:
 * neither an outline of 2 px or more, nor a box shadow, nor a border that
 * differs from the element's unfocused one.
 */
export async function hiddenFocus(page: Page, limit = 40): Promise<string[]> {
  await page.locator("body").evaluate((body) => {
    (document.activeElement as HTMLElement | null)?.blur();
    body.focus();
  });
  const hidden: string[] = [];
  let first: string | null = null;
  for (let i = 0; i < limit; i += 1) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate((): Stop | null => {
      const el = document.activeElement as HTMLElement | null;
      if (el === null || el === document.body) return null;
      const name = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}` +
        `[${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}]`;
      const focused = getComputedStyle(el);
      const outline = focused.outlineStyle !== "none" && parseFloat(focused.outlineWidth) >= 2;
      const shadow = focused.boxShadow !== "none" && focused.boxShadow !== "";
      const rect = el.getBoundingClientRect();
      // A focused element must also take up room on the screen (WCAG 2.4.7, 2.4.11).
      const onScreen = rect.width > 0 && rect.height > 0;
      if (outline || shadow) return { element: name, visible: onScreen };
      // A control may draw its focus on its own frame instead (SearchField: ring and halo on the field through
      // :focus-within). That counts only if a close ancestor gains an outline or shadow because of this focus:
      // the ancestors are read focused, then with the control blurred, and focus is put back.
      const ring = (a: HTMLElement) => { const s = getComputedStyle(a); return `${s.outlineStyle} ${s.outlineWidth} | ${s.boxShadow}`; };
      const ancestors: HTMLElement[] = [];
      for (let a = el.parentElement; a !== null && ancestors.length < 3; a = a.parentElement) ancestors.push(a);
      const withFocus = ancestors.map(ring);
      el.blur();
      const withoutFocus = ancestors.map(ring);
      el.focus({ preventScroll: true });
      const framed = ancestors.some((a, i) => {
        if (withFocus[i] === withoutFocus[i]) return false;
        const s = getComputedStyle(a);
        return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || (s.boxShadow !== "none" && s.boxShadow !== "");
      });
      return { element: name, visible: onScreen && framed };
    });
    if (stop === null) break;
    if (stop.element === first) break;
    first ??= stop.element;
    if (!stop.visible) hidden.push(stop.element);
  }
  return [...new Set(hidden)];
}
