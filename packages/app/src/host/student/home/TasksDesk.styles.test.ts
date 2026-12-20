import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { computed, parseCss } from "../css-test-helpers";

const sheet = readFileSync(new URL("./TasksDesk.module.css", import.meta.url), "utf8");
const rules = parseCss(sheet);

describe("task list layout and motion", () => {
  it("keeps numbers on the group headings and leaves the view switch text-only", () => {
    expect(computed(rules, ".num").display).toBe("none");
    const count = computed(rules, ".gcount");
    expect(count.color).toBe("var(--gold)");
    expect(count.background).toBeUndefined();
    expect(count["font-variant-numeric"]).toBe("tabular-nums");
    expect(computed(rules, ".sr").display).not.toBe("none");
  });

  it("allows unbroken course codes to fit the row", () => {
    expect(computed(rules, ".eyebrow")["overflow-wrap"]).toBe("anywhere");
    expect(computed(rules, ".eyebrow")["min-inline-size"]).toBe("0");
    expect(computed(rules, ".ghead")["overflow-wrap"]).toBe("anywhere");
  });

  it("keeps native disclosure and requires motion opt-in for the height transition", () => {
    const motion = sheet.slice(sheet.indexOf("@supports selector(details::details-content)"), sheet.indexOf(".ghead {"));
    expect(motion).toContain("(prefers-reduced-motion: no-preference)");
    expect(motion).toContain("interpolate-size: allow-keywords");
    for (const setting of ['data-animation="less"', 'data-animation="off"', 'data-display-motion="reduce"', 'data-look="Focus"']) {
      expect(motion).toContain(setting);
    }
    const reduce = "(prefers-reduced-motion: reduce)";
    expect(computed(rules, ".item", reduce).animation).toBe("none");
    expect(computed(rules, ".details", reduce).animation).toBe("none");
    expect(computed(rules, ".gchev", reduce).transition).toBe("none");
  });
});

it("avoids animating focused plan fields and retains touch targets on the compact row", () => {
  expect(sheet).toContain(".details[data-focus-plan] { animation: none; }");
  expect(sheet).toContain("prefers-reduced-motion: no-preference");
  for (const selector of [".item > .plan .planProgress", ".item > .plan .planAct"]) {
    expect(computed(rules, selector)["min-block-size"]).toBe("44px");
  }
});

it("keeps the task search and recovery controls easy to tap without zooming", () => {
  const touch = "(max-width: 640px), (pointer: coarse)";
  const clear = computed(rules, ".desk .search button", touch);
  expect(clear["inline-size"]).toBe("44px");
  expect(clear["block-size"]).toBe("44px");
  expect(computed(rules, ".desk .empty button", touch)["min-block-size"]).toBe("44px");
  expect(computed(rules, ".desk .search input", touch)["font-size"]).toBe("max(16px, 1rem)");
});

it("keeps the active task filter silver before measurement and while sliding", () => {
  for (const selector of ['.desk .filters[data-slide] > span[aria-hidden="true"]', '.desk .filters:not([data-slide]) > button[aria-pressed="true"]']) {
    expect(computed(rules, selector).background).toBe("#e7e7e5");
  }
  expect(computed(rules, '.desk .filters > button[aria-pressed="true"]').color).toBe("#20201f");
  expect(computed(rules, ".desk")["--gold"]).toBe("#dec18a");
});

it("keeps plan controls usable beyond the narrow card breakpoint, including landscape touch", () => {
  const touch = "(max-width: 900px), (pointer: coarse)";
  for (const selector of [".desk .gtop", ".desk .filters > button", ".desk .previousReceipt", ".desk .planProgress",
    ".desk .planLink", ".desk .planAct", ".desk .stepLabel", ".desk .stepInput", ".desk .stepDay", ".desk .stepRemove"]) {
    expect(computed(rules, selector, touch)["min-block-size"], selector).toBe("44px");
  }
  for (const selector of [".desk .stepRemove", ".desk .filters > button", ".desk .planAct", ".desk .planProgress"]) {
    expect(computed(rules, selector, touch)["min-inline-size"], selector).toBe("44px");
  }
  for (const selector of [".desk .stepInput", ".desk .stepDay"]) {
    expect(computed(rules, selector, touch)["font-size"]).toBe("max(16px, 1rem)");
  }
  expect(computed(rules, ".desk .actions", touch)["--task-pin-column"]).toBe("44px");
  expect(computed(rules, ":global(html[data-look][data-face]) .desk .actions > :is(button, a)", touch)["min-block-size"]).toBe("44px");
  expect(computed(rules, ".desk .stepInput")["font-size"]).toBeUndefined();
});
