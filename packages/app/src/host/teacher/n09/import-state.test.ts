import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

import { importState } from "./import-state";
import { importStateMessages } from "./import-state.messages.hr";

const change = (index: number, source: string, before: string | null = "") =>
  ({ entry: "change", index, source, before, after: "a", removed: "", inserted: "a" }) as unknown as ParagraphHistoryEntry;
const gap = (beforeIndex: number) => ({ entry: "gap", beforeIndex }) as unknown as ParagraphHistoryEntry;

describe("TEH-51: the label of an imported element", () => {
  it("says imported after the import and edited after a later change, at the step shown", () => {
    const history = [change(1, "import", null), change(2, "keyboard")];
    expect(importState(history, true, 1)).toBe("imported");
    expect(importState(history, true, 2)).toBe("edited");
    expect(importStateMessages.imported).toBe("uvezeno");
    expect(importStateMessages.edited).toBe("uvezeno, dorađeno");
  });

  it("labels a table an import created, though its cells carry no mark", () => {
    expect(importState([change(1, "import", null)], false, 1)).toBe("imported");
  });

  it("leaves typed elements alone, and a typed one whose imported words are gone", () => {
    expect(importState([change(1, "keyboard", null)], false, 1)).toBeNull();
    expect(importState([change(1, "keyboard"), change(2, "import"), change(3, "keyboard")], false, 3)).toBeNull();
  });

  it("does not guess where the record does not tell", () => {
    expect(importState([], true, 5)).toBe("unknown");
    expect(importState([change(1, "import", null), gap(2)], true, 2)).toBe("unknown");
    expect(importState([change(1, "import", null), gap(2), change(2, "keyboard")], true, 2)).toBe("edited");
  });

  it("claims no authorship", () => {
    expect(Object.values(importStateMessages).join(" ")).not.toMatch(/autor|napisa|student|sam[ao]? /i);
  });
});
