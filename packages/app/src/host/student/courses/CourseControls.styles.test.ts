import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { computed, contrast, parseCss, rgb } from "../css-test-helpers";

const works = parseCss(readFileSync(new URL("./WorksPage.module.css", import.meta.url), "utf8"));
const course = parseCss(readFileSync(new URL("./coursePage.module.css", import.meta.url), "utf8"));
const touch = "(max-width: 640px), (pointer: coarse)";

it("keeps the active work grouping readable on the silver background", () => {
  const active = computed(works, '.desk > [role="group"] [role="group"] > button[aria-pressed="true"]');
  expect(active.background).toBe("#e7e7e5");
  expect(contrast(rgb(active.background!), rgb(active.color!))).toBeGreaterThan(7);
});

it("expands the search clear target while keeping the icon compact", () => {
  const clear = '.filters input[type="search"] ~ button';
  expect(computed(works, clear, touch)).toMatchObject({ "inline-size": "44px", "block-size": "44px" });
  expect(computed(works, clear + " svg", touch)["inline-size"]).toBe("16px");
});

it("keeps search, sort and extension fields readable above the mobile keyboard", () => {
  for (const selector of ['.filters input[type="search"]', ".filters select", '.desk > [role="group"] select']) {
    expect(computed(works, selector, touch)["font-size"]).toBe("max(16px, 1rem)");
  }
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

it("enlarges the previous submission link, course disclosure and clear button on touch devices", () => {
  const list = parseCss(readFileSync(new URL("./courses.module.css", import.meta.url), "utf8"));
  expect(computed(list, ".previousReceipt", touch)).toMatchObject({ display: "inline-flex", "min-block-size": "44px" });
  for (const selector of ['.courseRow button[aria-controls^="zadaci-"]', '.courseSearch input[type="search"] ~ button']) {
    expect(computed(list, selector, touch)).toMatchObject({ "inline-size": "44px", "block-size": "44px" });
  }
  expect(computed(list, '.courseSearch input[type="search"]', touch)["font-size"]).toBe("max(16px, 1rem)");
});

it("keeps the course request and short section links tappable without disabling wrapping", () => {
  expect(computed(course, '.tasks button[aria-controls^="zahtjev-"]', touch)).toMatchObject({
    "inline-size": "44px", "block-size": "44px",
  });
  expect(computed(course, ".jumps", touch)["flex-wrap"]).toBe("wrap");
  expect(computed(course, ".jumps a", touch)).toMatchObject({ "min-inline-size": "44px", "min-height": "44px" });
});

it("matches student course section headings and keeps item titles in the interface face", () => {
  const news = parseCss(readFileSync(new URL("./AnnouncementList.module.css", import.meta.url), "utf8"));
  const heading = ':global([data-page="true"]) .list[data-role="student"] h2';
  expect(computed(news, heading).font).toBe(computed(course, ".tasks h2").font);
  expect(computed(news, '.list[data-role="student"] article > h3').font).toBe("600 var(--fs-md)/1.35 var(--ff-ui)");
  expect(computed(news, ".list h2").font).toBeUndefined();
  expect(computed(course, ".studentWeeks h3").font).toBe("600 var(--fs-title-sm)/1.32 var(--ff-ui)");
  expect(computed(course, ".term h3").font).toBe("600 var(--fs-md)/1.35 var(--ff-ui)");
});
