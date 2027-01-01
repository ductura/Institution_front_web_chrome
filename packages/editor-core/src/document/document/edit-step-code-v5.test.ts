import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "./edit-step";

// Document v5 §2.26: a recorded step may carry the further fields of a code block; the web reads them before it writes them.
const step = (attrs: Record<string, unknown>) => ({
  stepType: "replace",
  from: 3,
  to: 3,
  slice: {
    content: [{ type: "codeBlock", attrs: { caption: null, language: null, nodeId: null, ...attrs }, content: [{ type: "text", text: "a\nb" }] }],
  },
});
const run = (attrs: Record<string, unknown>, format: string = EDIT_STEP_FORMAT_V5) => parseEditSteps(format, [step(attrs)]);
const read = (attrs: Record<string, unknown>) => {
  const result = run(attrs);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return JSON.stringify(result);
};
const extras = { highlightLines: [{ from: 1, to: 2 }], origin: { fileName: "a.py", fromLine: 3, toLine: 4 }, role: "before" };

describe("further fields of a code block in an edit step", () => {
  it("are kept as written", () => {
    const written = read(extras);
    expect(written).toContain('"highlightLines":[{"from":1,"to":2}]');
    expect(written).toContain('"fileName":"a.py"');
    expect(written).toContain('"role":"before"');
  });

  it("are left out when null", () => {
    const written = read({ highlightLines: null, origin: null, role: null });
    expect(written).not.toContain("highlightLines");
    expect(written).not.toContain("origin");
    expect(written).not.toContain("role");
  });

  it("are refused outside the block, malformed, or before v5", () => {
    expect(run({ highlightLines: [{ from: 1, to: 3 }] }).ok).toBe(false);
    expect(run({ origin: { fileName: "x/a.py", fromLine: 1, toLine: 1 } }).ok).toBe(false);
    expect(run({ role: "input" }).ok).toBe(false);
    expect(run(extras, EDIT_STEP_FORMAT_V4).ok).toBe(false);
  });
});
