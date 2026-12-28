// The look of the student's pages stays usable by touch, keyboard and with less motion.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { computed, parseCss } from "../css-test-helpers";

const read = (path: string) => parseCss(readFileSync(new URL(path, import.meta.url), "utf8"));
const look = read("./look.module.css");
const plan = read("../home/Plan.module.css");
const timeline = read("../home/Timeline.module.css");
const phone = "(max-width:640.98px)";

describe("the student's look", () => {
  it("gives a finger 44 px on the controls of a page and never zooms a phone into a field", () => {
    for (const selector of [".btn", ".tabs button"]) expect(computed(look, selector)["min-height"], selector).toBe("44px");
    expect(computed(look, ".find").height).toBe("44px");
    expect(computed(look, ".row")["min-height"]).toBe("var(--row-h,56px)");
    for (const selector of [".link", ".step"]) expect(computed(look, selector, phone)["min-height"], selector).toBe("44px");
    expect(computed(look, ".pin", phone)["--pin-size"]).toBe("44px");
    expect(computed(look, ".find input", phone)["font-size"]).toBe("16px");
  });
  it("lets long course codes and titles break instead of widening the page", () => {
    for (const selector of [".row strong", ".panel h2", ".root .told", ".root .text", ".note p"]) expect(computed(look, selector)["overflow-wrap"], selector).toBe("anywhere");
  });
  it("shows the keyboard's focus and stops motion when asked", () => {
    expect(computed(look, '.root :focus-visible:not([tabindex="-1"],input[type="search"])').outline).toContain("var(--focus-ring)");
    expect(computed(look, ".find:focus-within").outline).toContain("var(--focus-ring)");
    expect(computed(look, ".root *", "(prefers-reduced-motion:reduce)")).toMatchObject({ animation: "none!important", transition: "none!important" });
  });
  it("keeps a text for assistive technology in the page", () => {
    expect(computed(look, ".sr").display).toBeUndefined();
    expect(computed(look, ".sr").position).toBe("absolute");
  });
  it("draws the semester's sheets in the course's own colour and scrolls them on a phone", () => {
    expect(computed(timeline, ".due .rb").fill).toBe("var(--c)");
    expect(computed(timeline, ".sem .run")["overflow-x"]).toBe("auto");
    expect(computed(timeline, ".axis", phone)["min-width"]).toBe("900px");
  });
  it("keeps the plan's editing usable by touch, landscape included", () => {
    const touch = "(max-width: 900px), (pointer: coarse)";
    for (const selector of [".planAct", ".stepLabel", ".stepInput", ".stepDay", ".stepRemove"]) expect(computed(plan, selector, touch)["min-block-size"], selector).toBe("44px");
    for (const selector of [".planAct", ".stepRemove"]) expect(computed(plan, selector, touch)["min-inline-size"], selector).toBe("44px");
    for (const selector of [".stepInput", ".stepDay"]) expect(computed(plan, selector, touch)["font-size"]).toBe("max(16px, 1rem)");
  });
});
