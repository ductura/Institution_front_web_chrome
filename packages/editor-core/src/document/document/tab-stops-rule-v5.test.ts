// Contract v5 §2.18 and §2.36 (ED-POB-121): the web takes and keeps tab stops and the horizontal rule.
import { describe, expect, it } from "vitest";

import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

const id = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, "0")}`;
const line = (tabStops: unknown) => ({ type: "paragraph", id: id(1), children: [{ type: "text", text: "a\tb", marks: [] }], layout: { tabStops } });
const rule = { type: "horizontalRule", id: id(2) };
const v5 = (...nodes: unknown[]) => validateDocumentV5({ schemaVersion: 5, sources: [], nodes });
const codes = (result: ReturnType<typeof v5>) => (result.ok ? [] : result.errors.map((error) => error.code));

describe("tab stops and the horizontal rule", () => {
  it("are kept as they are written", () => {
    const nodes = [line([{ align: "left", position: 1 }, { align: "decimal", leader: "dots", position: 31_680 }]), rule];
    const result = v5(...nodes);
    expect(result.ok && result.doc.nodes).toEqual(nodes);
  });

  it("refuses a stop that is not further right, an unknown word and an empty or long list", () => {
    const stop = (position: number) => ({ align: "left", position });
    for (const tabStops of [[], Array.from({ length: 21 }, (_, i) => stop(i + 1)), [stop(2), stop(2)], [stop(0)], [{ align: "bar", position: 1 }], [{ ...stop(1), leader: null }]])
      expect(codes(v5(line(tabStops)))).toContain("LAYOUT_TAB_STOPS_INVALID");
    expect(codes(v5(line([{ ...stop(1), width: 1 }])))).toEqual(["UNKNOWN_FIELD"]);
  });

  it("is a v5 block with no field, outside a box", () => {
    expect(codes(v5({ ...rule, width: 2 }))).toEqual(["UNKNOWN_FIELD"]);
    expect(codes(v5({ type: "box", id: id(3), kind: "example", children: [rule] }))).toContain("BOX_CHILDREN_INVALID");
    const v4 = validateDocumentV4({ schemaVersion: 4, sources: [], nodes: [rule] });
    expect(v4.ok ? [] : v4.errors.map((error) => error.code)).toEqual(["NODE_TYPE_INVALID"]);
  });
});
