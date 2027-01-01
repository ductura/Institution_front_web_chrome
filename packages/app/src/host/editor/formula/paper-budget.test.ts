import { beforeAll, afterEach, describe, expect, it } from "vitest";

import { setExpansionLimit } from "../../../../../../src/components/editor/rich/blocks/katex-bound.ts";
import { loadKatex } from "./katex.ts";
import { formulasPastBudget, pastBudgetNodes } from "./render.ts";

const uses = (name: string) => ({ tex: `\\def\\${name}{xy} \\${name}`, display: false });
const plain = { tex: "a+b", display: false };

describe("the bound for a whole work", () => {
  beforeAll(async () => { await loadKatex(); });
  afterEach(() => setExpansionLimit());

  it("takes ordinary formulas", () => {
    expect(formulasPastBudget([uses("one"), plain, uses("two")])).toEqual([false, false, false]);
  });

  it("counts in document order, and a formula that uses nothing still passes", () => {
    setExpansionLimit(1_000, 5);
    expect(formulasPastBudget([uses("one"), uses("two"), uses("three"), plain])).toEqual([false, false, true, false]);
  });

  it("finds the formulas of a document wherever they stand", () => {
    setExpansionLimit(1_000, 3);
    const first = { type: "inlineFormula", tex: uses("one").tex };
    const second = { type: "formula", tex: uses("two").tex };
    const doc = { nodes: [{ type: "paragraph", children: [first] }, { type: "box", children: [second] }] };
    expect([...pastBudgetNodes(doc)]).toEqual([second]);
  });
});
