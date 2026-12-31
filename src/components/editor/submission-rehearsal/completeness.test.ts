import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import type { RulesRead } from "../../../../packages/app/src/host/editor/format-check/format-rules-port";
import { completenessOf } from "./completeness";

// GR-174: invented text and rules only.
const schema = new Schema({
  nodes: {
    doc: { content: "block+", attrs: { sources: { default: [] } } },
    heading: { group: "block", content: "text*", attrs: { level: { default: 1 } } },
    paragraph: { group: "block", content: "text*" },
    text: {},
  },
});
const doc = (parts: [string, string][], sources: unknown[] = []) => schema.node("doc", { sources },
  parts.map(([kind, text]) => schema.node(kind, null, text ? schema.text(text) : [])));
const rules = (requiredSections: string[], minSources = 0): RulesRead => ({
  kind: "ready", faculty: null,
  rules: { wordMin: null, wordMax: null, minSources, requiredSections, citationStyle: "fpzg", font: null, size: null, spacing: null },
});
const marks = (read: RulesRead, d: ReturnType<typeof doc>) => completenessOf(read, d).map((r) => r.mark);

describe("GR-174: parts and literature before the deadline", () => {
  it("gives two warnings for a work without literature and without a required part", () => {
    const rows = completenessOf(rules(["Zaključak"]), doc([["heading", "Uvod"], ["paragraph", "Ogledni tekst."]]));
    expect(rows.map((r) => r.mark)).toEqual(["missing", "missing"]);
    expect(rows[0]!.detail).toContain("Zaključak");
  });

  it("accepts a typed list under the literature heading", () => {
    expect(marks(rules(["Uvod"]), doc([["heading", "Uvod"], ["paragraph", "Ogledni tekst."], ["heading", "Literatura"], ["paragraph", "Novak, I. (2018). Ogledni naslov."]])))
      .toEqual(["ok", "ok"]);
  });

  it("warns about an empty list under the literature heading, cited in the text or not", () => {
    for (const text of ["Ogledni tekst.", "Ogledni tekst (Horvat, 2020)."]) {
      const d = doc([["paragraph", text], ["heading", "Literatura"], ["paragraph", ""], ["heading", "Prilozi"], ["paragraph", "Ogledni prilog."]]);
      expect(completenessOf(rules([]), d)[1]).toMatchObject({ mark: "missing", detail: "U radu još nema literature." });
    }
  });

  it("counts entries under a subheading of the list, and not the subheading itself", () => {
    const list = (parts: [string, string, number?][]) => schema.node("doc", null, parts.map(([kind, text, level]) =>
      schema.node(kind, level ? { level } : null, text ? schema.text(text) : [])));
    expect(marks(rules([]), list([["heading", "Literatura"], ["heading", "Knjige", 2], ["paragraph", "Novak, I. (2018). Ogledni naslov."]]))[1]).toBe("ok");
    expect(marks(rules([]), list([["heading", "Literatura"], ["heading", "Knjige", 2], ["paragraph", ""]]))[1]).toBe("missing");
  });

  it("warns when the work has fewer sources than the task asks for", () => {
    const d = doc([["paragraph", "Ogledni tekst."]], [{ id: "11111111-1111-4111-8111-111111111111", type: "book", title: "Ogledni naslov", authors: [] }]);
    expect(completenessOf(rules([], 3), d)[1]).toMatchObject({ mark: "missing", detail: "Uputa traži najmanje izvora: 3. U radu ih je: 1." });
  });

  it("says the parts are not known while the rules are not there", () => {
    expect(marks({ kind: "unavailable" }, doc([["paragraph", "Ogledni tekst."]]))).toEqual(["info", "missing"]);
  });
});
