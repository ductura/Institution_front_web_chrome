import { describe, expect, it } from "vitest";

import { rowToolInfo, TOOL_DESCRIPTIONS, toolGroup, TOOL_GROUPS } from "./tool-tip";

// ED-DIZ (alatna traka, Daniel 9. 12.): every tool of the student's row says what it is and which group it belongs to.
const ROW_IDS = [
  "undo", "redo", "blockStyle", "bold", "italic", "marker", "bulletList", "numberedList", "quote",
  "align", "cite", "footnote", "table", "char", "comment", "hole", "marks", "insert", "convert", "cntHole", "cntCmt", "cntSrc", "send",
  "find", "view", "export", "focus", "commands", "help", "more", "history", "read",
];
const GROUPS = ["Pisanje", "Izvori i bilješke", "Umetanje", "Provjera i slanje", "Dokument"];

const button = (attrs: Record<string, string>, text = "") => ({ getAttribute: (n: string) => attrs[n] ?? null, textContent: text });

describe("tool tip of the student's row", () => {
  it("gives every tool of the row a sentence and a group", () => {
    for (const id of ROW_IDS) {
      expect(TOOL_DESCRIPTIONS[id], `${id} description`).toBeTruthy();
      expect(GROUPS, `${id} group`).toContain(toolGroup(id));
    }
    for (const group of Object.values(TOOL_GROUPS)) expect(GROUPS).toContain(group);
  });
  it("keeps the interface text free of the middle dot", () => {
    for (const text of [...Object.values(TOOL_DESCRIPTIONS), ...Object.values(TOOL_GROUPS)]) expect(text).not.toContain("·");
  });
  it("reads a row button: id from data-tool or data-counter, name from aria-label or text", () => {
    expect(rowToolInfo(button({ "data-tool": "cite" }, "Navod"))).toEqual({ id: "cite", name: "Navod", shortcut: undefined });
    expect(rowToolInfo(button({ "data-tool": "insert", "aria-label": "Umetni ▾" }))?.name).toBe("Umetni");
    expect(rowToolInfo(button({ "data-counter": "cntHole", "aria-label": "Za provjeru: 3" }))).toEqual({ id: "cntHole", name: "Za provjeru", shortcut: undefined });
    expect(rowToolInfo(button({ "data-tool": "find", "aria-keyshortcuts": "Control+F Meta+F" }, "Traži"))?.shortcut).toBe("Control+F");
  });
  it("ignores a button that is not a tool of the row", () => {
    expect(rowToolInfo(button({ "aria-label": "Zatvori" }))).toBeNull();
    expect(rowToolInfo(button({ "data-tool": "cite" }, "  "))).toBeNull();
  });
});
