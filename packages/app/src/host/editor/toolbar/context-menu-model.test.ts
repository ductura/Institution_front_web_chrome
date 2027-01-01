import { describe, expect, it } from "vitest";

import { textMenuEntries, type MenuContext } from "./context-menu-model";
import { toolbarBehaviourHr as t } from "./messages.hr";

const base: MenuContext = { role: "student", editable: true, hasSelection: true, canComment: true };
const hasPasteNote = (c: MenuContext) => textMenuEntries(c)?.some((e) => e.kind === "note" && e.label === t.menuPlainPaste) ?? false;

describe("the Ctrl+Shift+V note of the right-click menu", () => {
  it("is offered to a keyboard, with and without a selection", () => {
    expect(hasPasteNote(base)).toBe(true);
    expect(hasPasteNote({ ...base, hasSelection: false })).toBe(true);
  });

  it("is left out for a finger, which cannot press it", () => {
    expect(hasPasteNote({ ...base, touch: true })).toBe(false);
    expect(hasPasteNote({ ...base, touch: true, hasSelection: false })).toBe(false);
  });
});
