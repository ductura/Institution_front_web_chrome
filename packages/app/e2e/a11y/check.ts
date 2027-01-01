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

/**
 * Switches the theme as the shell's toggle does: the attribute on <html> that the tokens read. The kept settings come
 * first (data-face is theirs): applied after the switch they would put the old theme back. As in `settle`, 5 s at most.
 */
export async function setTheme(page: Page, theme: Theme) {
  await page.locator("html[data-face]").waitFor({ state: "attached", timeout: 5_000 }).catch(() => {});
  await page.locator("html").evaluate((html, value) => html.setAttribute("data-theme", value), theme);
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await settle(page);
}

/**
 * Waits until the screen a theme switch or a new viewport width left behind has settled: no finite animation or
 * transition is running (the rail's width, the page's glide, colours) and the controls have kept their place for five
 * frames running. Endless animations, such as a spinner, are not waited for, and after 5 s the screen is measured as it
 * is. axe then measures the screen as it stays: just after the switch to 400 px the page is still gliding and the bar's
 * menu button briefly lies over the back link, which axe would report as too small a target.
 */
export async function settle(page: Page) {
  await page.evaluate(async () => {
    const until = performance.now() + 5000;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const moving = () => document.getAnimations().filter((animation) => animation.playState === "running"
      && Number.isFinite(animation.effect?.getComputedTiming().endTime ?? Infinity));
    const layout = () => [...document.querySelectorAll("a, button, input, select, textarea, [tabindex]")]
      .map((el) => { const r = el.getBoundingClientRect(); return `${r.x},${r.y},${r.width},${r.height}`; }).join(";");
    let last = "";
    for (let calm = 0; calm < 5 && performance.now() < until;) {
      await frame();
      const now = layout();
      calm = now === last && moving().length === 0 ? calm + 1 : 0;
      last = now;
    }
  });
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
  // A control whose colours are still in transition gives a false contrast finding.
  await settle(page);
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
 * neither an outline of 2 px or more, nor a box shadow on the element, nor a
 * changed ring on the component's frame right around it.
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
      // ED-TECNA-LJESTVICA: computed widths are in the element's own px; under CSS zoom the ring is measured on screen.
      // The browser snaps the ring to whole screen px and prints the width to 6 digits ("1.51515px" at 1.32), so the
      // product is rounded to hundredths before it meets the same 2 px floor.
      const zoom = (el as HTMLElement & { currentCSSZoom?: number }).currentCSSZoom ?? 1;
      const screenPx = (w: string) => Math.round(parseFloat(w) * zoom * 100) / 100;
      const ring = (s: CSSStyleDeclaration) => ({
        shown: (s.outlineStyle !== "none" && screenPx(s.outlineWidth) >= 2) || (s.boxShadow !== "none" && s.boxShadow !== ""),
        key: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor} ${s.boxShadow} ${s.borderColor}`,
      });
      const own = ring(getComputedStyle(el)).shown;
      // The indicator may be drawn by the component's own frame right around the element (a search field's edge
      // around its input): one of the two nearest ancestors must show a ring that differs from the same ancestor
      // in an unfocused copy of the component, inserted for the measurement and removed at once.
      let framed = false;
      const chain = [el.parentElement, el.parentElement?.parentElement].filter((a): a is HTMLElement => a != null);
      const outer = chain.at(-1);
      if (!own && outer !== undefined && outer.parentElement !== null) {
        const copy = outer.cloneNode(true) as HTMLElement;
        copy.setAttribute("inert", "");
        copy.setAttribute("aria-hidden", "true");
        outer.after(copy);
        framed = chain.some((a) => {
          const twin = a === outer ? copy : copy.children[Array.prototype.indexOf.call(outer.children, a)];
          if (twin === undefined) return false;
          // A transition that has only just started would still show the unfocused ring.
          for (const anim of a.getAnimations()) anim.finish();
          const now = ring(getComputedStyle(a));
          const rest = ring(getComputedStyle(twin));
          const box = a.getBoundingClientRect();
          return now.shown && now.key !== rest.key && box.width > 0 && box.height > 0;
        });
        copy.remove();
      }
      const rect = el.getBoundingClientRect();
      // A focused element must also take up room on the screen (WCAG 2.4.7, 2.4.11).
      const onScreen = rect.width > 0 && rect.height > 0;
      return { element: name, visible: onScreen && (own || framed) };
    });
    if (stop === null) break;
    if (stop.element === first) break;
    first ??= stop.element;
    if (!stop.visible) hidden.push(stop.element);
  }
  // Leave focus where the scan started it (on the document), not on the last stop: when the Tab cycle comes
  // back round, that stop is the skip link, and the next checks would see the screen with it raised over the
  // bar (on a phone over the back link, which axe then finds too small).
  await page.locator("body").evaluate((body) => {
    (document.activeElement as HTMLElement | null)?.blur();
    body.focus();
  });
  return [...new Set(hidden)];
}
