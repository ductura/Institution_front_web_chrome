import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { computed, parseCss } from "./css-test-helpers";

it("keeps the confirmation anchored while Dialog animates translate", () => {
  const rules = parseCss(readFileSync(new URL("./StudentConfirmation.module.css", import.meta.url), "utf8"));
  const dialog = ".confirm > dialog[open]";
  const mobile = "(max-width: 640px), (max-height: 480px) and (orientation: landscape)";
  expect(computed(rules, dialog).transform).toBe("translatey(-50%)");
  expect(computed(rules, dialog, mobile).transform).toBe("translatey(-100%)");
  expect(computed(rules, dialog, mobile).translate).toBeUndefined();
});

it.each([
  "./courses/coursePage.module.css", "./courses/WorksPage.module.css",
  "./home/WeekPage.module.css", "./submission/revision-review/review.module.css",
])("uses shared feedback timing and respects both system and app motion preferences in %s", path => {
  const rules = parseCss(readFileSync(new URL(path, import.meta.url), "utf8"));
  const transitions = rules.filter(rule => rule.decls.transition);
  expect(transitions.length).toBeGreaterThan(0);
  for (const rule of transitions) {
    expect(rule.media).toBe("(prefers-reduced-motion: no-preference)");
    expect(rule.decls.transition).toContain("var(--motion-feedback) var(--motion-ease)");
    for (const selector of rule.selectors) {
      for (const mode of ['data-display-motion="reduce"', 'data-animation="off"', 'data-animation="less"', 'data-look="focus"']) {
        expect(selector).toContain(mode);
      }
    }
  }
});
