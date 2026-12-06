import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { computed, mediaOf, parseCss, REDUCED_TRANSPARENCY, stateRules, type Rule } from "./css-test-helpers";

// Regression guard for the glass student cards merged in WEB#1575 (#1571, #1572): every hand-made student card has
// the surface of the shared Card of @ductura/ui. Only tests; the CSS is the contract.
const CARD = parseCss(readFileSync(new URL("../../../../ui/src/components/Card.module.css", import.meta.url), "utf8"));
const css = (path: string) => parseCss(readFileSync(new URL(path, import.meta.url), "utf8"));

const TARGETS: { name: string; rules: Rule[]; selector: string }[] = [
  ...[".card", ".course", ".continue"].map((selector) => ({ name: `Home ${selector}`, rules: css("./home/Home.module.css"), selector })),
  ...[".card", ".course"].map((selector) => ({ name: `courses ${selector}`, rules: css("./courses/courses.module.css"), selector })),
  { name: "Enrol .card", rules: css("./enrol/Enrol.module.css"), selector: ".card" },
  { name: "EnrolledCourse .card", rules: css("./enrol/EnrolledCourse.module.css"), selector: ".card" },
  { name: "Notice .card", rules: css("./notice/Notice.module.css"), selector: ".card" },
];

const SURFACE = ["background", "border", "border-radius", "box-shadow", "isolation"] as const;
// Motion of a card: a shift (transform, translate, scale, rotate) or an animation. On hover also a move by offsets.
const MOTION = /^(transform|translate|scale|rotate|animation.*)$/;
const HOVER_SHIFT = /^(transform|translate|scale|rotate|animation.*|top|left|right|bottom|inset.*|margin.*)$/;

describe("the shared Card is what the student cards are compared with", () => {
  it("has a complete surface and a blur and rim on its pseudo-elements", () => {
    const card = computed(CARD, ".card");
    for (const name of SURFACE) expect(card[name], name).toBeTruthy();
    expect(computed(CARD, ".card::before")["backdrop-filter"]).toBe("var(--glass-blur)");
    expect(computed(CARD, ".card::before")["pointer-events"]).toBe("none");
    expect(computed(CARD, ".card::after")["pointer-events"]).toBe("none");
    expect(computed(CARD, ".card", REDUCED_TRANSPARENCY).background).toBe("var(--card)");
  });
});

describe.each(TARGETS)("student card $name is the glass of the shared Card", ({ rules, selector }) => {
  const card = computed(CARD, ".card");
  const own = computed(rules, selector);

  it.each(SURFACE)("has the Card's %s", (name) => {
    expect(own[name]).toBe(card[name]);
  });

  it("keeps the surface out of layout queries", () => {
    for (const query of mediaOf(rules, selector)) {
      if (query === REDUCED_TRANSPARENCY) continue;
      for (const name of SURFACE) expect(computed(rules, selector, query)[name]).toBe(own[name]);
    }
  });

  it("puts the blur only on ::before and the rim only on ::after, both without pointer events", () => {
    expect(own["backdrop-filter"]).toBeUndefined();
    expect(own["-webkit-backdrop-filter"]).toBeUndefined();
    expect(own["mask"]).toBeUndefined();
    const before = computed(rules, `${selector}::before`);
    expect(before["backdrop-filter"]).toBe(computed(CARD, ".card::before")["backdrop-filter"]);
    expect(before["pointer-events"]).toBe("none");
    const after = computed(rules, `${selector}::after`);
    expect(after.background).toBe(computed(CARD, ".card::after").background);
    expect(after.mask).toBe(computed(CARD, ".card::after").mask);
    expect(after["pointer-events"]).toBe("none");
    expect(after["backdrop-filter"]).toBeUndefined();
  });

  it("is the opaque --card with reduced transparency", () => {
    expect(computed(rules, selector, REDUCED_TRANSPARENCY).background).toBe("var(--card)");
  });

  it("has no hover lift and no entry animation", () => {
    for (const target of [selector, `${selector}::before`, `${selector}::after`]) {
      for (const [name, value] of Object.entries(computed(rules, target))) {
        if (MOTION.test(name)) throw new Error(`${target} declares ${name}: ${value}`);
      }
    }
    expect(computed(rules, selector).transition ?? "").not.toMatch(/transform|all/);
    for (const rule of stateRules(rules, selector)) {
      for (const name of Object.keys(rule.decls)) expect(name, rule.selectors.join()).not.toMatch(HOVER_SHIFT);
    }
  });
});
