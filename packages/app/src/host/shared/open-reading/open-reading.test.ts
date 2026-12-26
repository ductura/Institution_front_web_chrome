import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { openReadingMessages as t } from "./messages.hr";
import { openFactOf, OpenReading } from "./OpenReading";

describe("explanations beside a fact of the record", () => {
  const paste = { source: "paste", kind: "insert" } as const;
  const text = [{ removed: "", inserted: "Tekst" }];

  it("requires a named transfer and a text insertion in that change", () => {
    expect(openFactOf(paste, text)).toBe("paste");
    expect(openFactOf({ source: "import", kind: "replace" }, [{ removed: "", inserted: "" }, ...text])).toBe("import");
    expect(openFactOf({ source: "ai-transfer", kind: "insert" }, text)).toBe("assistant");
    for (const kind of ["delete", "format", "structure"] as const) {
      expect(openFactOf({ ...paste, kind }, text)).toBeNull();
    }
    expect(openFactOf(paste, [])).toBeNull();
    expect(openFactOf(paste, [{ removed: "", inserted: "  " }])).toBeNull();
  });

  it("does not treat a moved suffix as new text in a multi-block change", () => {
    const split = [{ removed: "kraj", inserted: "" }, { removed: "", inserted: "kraj" }];
    expect(openFactOf(paste, split)).toBeNull();
    expect(openFactOf(paste, [...split, { removed: "", inserted: " " }])).toBeNull();
    expect(openFactOf(paste, [...split, { removed: "", inserted: "k" }])).toBe("paste");
    expect(openFactOf(paste, [...split, { removed: "", inserted: "novi" }])).toBe("paste");
  });

  it("does not reinterpret other sources or changes with a known operation", () => {
    for (const source of ["editor", "cut", "composition", "citation-form", "drop", "unattributed", "keyless-input", "system-replacement"] as const) {
      expect(openFactOf({ ...paste, source }, text)).toBeNull();
    }
    expect(openFactOf({ ...paste, studio: "insert" }, text)).toBeNull();
    expect(openFactOf({ ...paste, suggestion: { authorRole: "teacher", beforeRevision: 1 } }, text)).toBeNull();
    expect(openFactOf({ ...paste, restore: { revision: 3, restoredFromRevision: 1 } }, text)).toBeNull();
  });

  // R-119: several explanations stay open; no number, share, order of likelihood or word of guilt is ever among them.
  it("always leaves more than one explanation open and never weighs them", () => {
    for (const { limit, explanations, questions } of Object.values(t.facts)) {
      expect(explanations.length).toBeGreaterThanOrEqual(3);
      expect(questions.length).toBeGreaterThanOrEqual(1);
      expect([limit, ...explanations, ...questions].join(" ")).not.toMatch(/\d|%|vjerojatn|sumnj|prevar|prepisa|kršenj/i);
    }
    const html = renderToStaticMarkup(createElement(OpenReading, { fact: "paste" }));
    expect(html).toContain(t.order);
    for (const text of [...t.facts.paste.explanations, ...t.facts.paste.questions]) expect(html).toContain(text);
  });
});
