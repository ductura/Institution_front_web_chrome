// LM-N4-WEB: which text "Traži izvor" searches for. Every sentence here is invented.
import { Schema } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { CLAIM_MAX, claimAt, claimQuery } from "./claim";

const schema = new Schema({ nodes: { doc: { content: "block+" }, paragraph: { group: "block", content: "text*" }, text: {} } });

function stateOf(paragraphs: string[], from: number, to = from) {
  const doc = schema.node("doc", null, paragraphs.map((p) => schema.node("paragraph", null, p ? [schema.text(p)] : [])));
  return EditorState.create({ doc, selection: TextSelection.create(doc, from, to) });
}

const TEXT = "Prva tvrdnja o vrtu. Druga tvrdnja o rijeci [izvor].";

describe("claimAt", () => {
  it("takes the sentence at the caret, without its closing punctuation", () => {
    const state = stateOf([TEXT], 25);
    const claim = claimAt(state)!;
    expect(claim.query).toBe("Druga tvrdnja o rijeci");
    expect(state.doc.textBetween(claim.from, claim.to)).toBe("Druga tvrdnja o rijeci [izvor]");
  });

  it("takes the selection as it is, also across paragraphs", () => {
    expect(claimAt(stateOf([TEXT], 1, 5))?.query).toBe("Prva");
    expect(claimAt(stateOf(["Prvi odlomak", "Drugi odlomak"], 1, 21))?.query).toBe("Prvi odlomak Drugi");
  });

  it("finds nothing in an empty paragraph, in a selection of spaces or in two letters", () => {
    expect(claimAt(stateOf([""], 1))).toBeNull();
    expect(claimAt(stateOf(["a    b"], 2, 5))).toBeNull();
    expect(claimAt(stateOf(["ab"], 1, 3))).toBeNull();
  });
});

describe("claimQuery", () => {
  it("drops the places left for later and control characters", () => {
    expect(claimQuery("  Vrt\u0007 raste [?]\n brzo [IZVOR] . ")).toBe("Vrt raste brzo.");
  });

  it("cuts a long claim at a word and never inside a surrogate pair", () => {
    const long = claimQuery("riječ ".repeat(80));
    expect(long.length).toBeLessThanOrEqual(CLAIM_MAX);
    expect(long.endsWith("riječ")).toBe(true);
    const one = claimQuery("a" + "😀".repeat(200));
    expect(one.length).toBeLessThanOrEqual(CLAIM_MAX);
    expect(/[\uD800-\uDFFF]/u.test(one)).toBe(false);
  });
});
