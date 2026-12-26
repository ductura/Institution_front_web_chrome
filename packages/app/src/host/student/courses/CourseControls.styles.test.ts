import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { computed, contrast, parseCss, rgb } from "../css-test-helpers";

const works = parseCss(readFileSync(new URL("./WorksPage.module.css", import.meta.url), "utf8"));
const course = parseCss(readFileSync(new URL("./coursePage.module.css", import.meta.url), "utf8"));
const touch = "(max-width: 640px), (pointer: coarse)";

const look = parseCss(readFileSync(new URL("../look/look.module.css", import.meta.url), "utf8"));
const phone = "(max-width:640.98px)";

it("marks the pressed view of the works by its ink and a gold line under it (look A), not by a colour alone", () => {
  expect(computed(look, ".tabs button[aria-pressed=true]")).toMatchObject({ color: "var(--ink)", "border-color": "var(--accent)", "font-weight": "600" });
});

it("gives the display choices of the works a finger's height on a phone", () => {
  expect(computed(works, ".display", phone)["min-height"]).toBe("44px");
  expect(computed(works, ".prefs select", phone).height).toBe("44px");
  expect(computed(works, ".prefs .check", phone)["min-height"]).toBe("44px");
});

it("keeps search, sort and extension fields readable above the mobile keyboard", () => {
  expect(computed(look, ".find input", phone)["font-size"]).toBe("16px");
  expect(computed(works, ".prefs select", phone)["font-size"]).toBe("max(16px,1rem)");
  for (const selector of ['.requestField input[type="text"]', ".requestForm textarea"]) {
    expect(computed(course, selector, touch)["font-size"]).toBe("max(16px, 1rem)");
  }
});

it("sizes the opener and navigation separately from the seven day columns", () => {
  const buttons = computed(course, ".requestField button:not([data-day])", touch);
  expect(buttons).toMatchObject({ "min-inline-size": "44px", "min-block-size": "44px" });
  const day = computed(course, '.requestField [role="grid"] button[data-day]', touch);
  expect(day).toMatchObject({ width: "100%", "min-width": "0", "min-block-size": "44px" });
  expect(day["min-inline-size"]).toBeUndefined();
});

it("gives the index, the links, the materials and the ruler of the course page a finger's height on a phone", () => {
  const sections = parseCss(readFileSync(new URL("./CourseSections.module.css", import.meta.url), "utf8"));
  const weeks = parseCss(readFileSync(new URL("./weekly-plan/StudentWeeks.module.css", import.meta.url), "utf8"));
  for (const selector of [".rail nav a", ".rail section li>a"]) expect(computed(sections, selector, phone)["min-height"]).toBe("44px");
  expect(computed(weeks, ".weeks ul li>a", phone)["min-height"]).toBe("44px");
  expect(parseFloat(computed(weeks, ".ruler>:not(:first-child)", phone).height!)).toBeGreaterThanOrEqual(44);
  // Eight columns: a week is 44 px wide on a 390 px phone.
  expect(computed(weeks, ".ruler", phone)["grid-template-columns"]).toBe("repeat(8,1fr)");
});

it("keeps the code field large and readable, and the course links of the list tappable", () => {
  const enrol = parseCss(readFileSync(new URL("../enrol/Enrol.module.css", import.meta.url), "utf8"));
  expect(computed(enrol, ".field input")).toMatchObject({ "min-height": "68px", "font-size": "var(--fs-page)" });
  const desk = parseCss(readFileSync(new URL("./CourseDesk.module.css", import.meta.url), "utf8"));
  expect(computed(desk, ".tasks a:first-child", phone)["min-height"]).toBe("44px");
});

it("gives every section of the course page the same serif heading and keeps item titles in the interface face", () => {
  const sections = parseCss(readFileSync(new URL("./CourseSections.module.css", import.meta.url), "utf8"));
  expect(computed(sections, ".head h2").font).toBe("600 var(--fs-title-sm)/1.25 var(--head)");
  expect(computed(sections, ".news article>h3").font).toBe("600 var(--fs-ui)/1.35 var(--ff-ui)");
  expect(computed(sections, ".section h3").font).toBe("600 var(--fs-ui)/1.5 var(--ff-ui)");
});
