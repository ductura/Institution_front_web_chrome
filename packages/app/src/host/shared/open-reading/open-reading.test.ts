import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { openReadingMessages as t } from "./messages.hr";
import { openFactsOf, OpenReading } from "./OpenReading";

describe("explanations beside a fact of the record", () => {
  it("speaks of what the record leaves open, and of nothing it names or of plain typing", () => {
    expect(openFactsOf({ source: "paste" }, false)).toEqual(["paste"]);
    expect(openFactsOf({ source: "drop" }, true)).toEqual(["gap", "paste"]);
    expect(openFactsOf({ source: "ai-transfer" }, false)).toEqual(["assistant"]);
    for (const source of ["editor", "cut", "composition", "citation-form"] as const) expect(openFactsOf({ source }, false)).toEqual([]);
    for (const named of [{ suggestion: {} }, { restore: {} }, { studio: true }]) expect(openFactsOf({ source: "unattributed", ...named }, false)).toEqual([]);
    expect(renderToStaticMarkup(createElement(OpenReading, { facts: [] }))).toBe("");
  });

  // R-119: several explanations stay open; no number, share, order of likelihood or word of guilt is ever among them.
  it("always leaves more than one explanation open and never weighs them", () => {
    for (const { limit, explanations, questions } of Object.values(t.facts)) {
      expect(explanations.length).toBeGreaterThanOrEqual(3);
      expect(questions.length).toBeGreaterThanOrEqual(1);
      expect([limit, ...explanations, ...questions].join(" ")).not.toMatch(/\d|%|vjerojatn|sumnj|prevar|prepisa|kršenj/i);
    }
    const html = renderToStaticMarkup(createElement(OpenReading, { facts: ["paste"] }));
    expect(html).toContain(t.order);
    for (const text of [...t.facts.paste.explanations, ...t.facts.paste.questions]) expect(html).toContain(text);
  });
});
