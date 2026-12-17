// @vitest-environment jsdom
// ED-OGL-3: groups as the sample's palette lists them, and the search that ignores diacritics (through the UI's foldSearch).
import { Editor } from "@tiptap/core";
import { fold, visibleCommands } from "@ductura/ui";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { paletteActions } from "./palette";
import { COMMAND_GROUP, PALETTE_GROUPS } from "./palette-groups";

function editorWith(editable: boolean) {
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1" }, content: [{ type: "text", text: "Izmišljen tekst." }] }] } });
}

describe("palette groups and search (ED-OGL-3)", () => {
  it("names the sample's nine groups in its order, and every mapped command stands in one", () => {
    expect(PALETTE_GROUPS).toEqual(["Rad", "Pogled", "Uz tekst", "Pregled", "Dokument", "Pisanje", "Umetanje", "Oblikovanje", "Literatura"]);
    for (const group of Object.values(COMMAND_GROUP)) expect(PALETTE_GROUPS).toContain(group);
  });

  it("puts the case and move commands under Oblikovanje and lists a read-only work in fewer groups", () => {
    const writable = paletteActions(editorWith(true), () => {});
    expect(writable.find((a) => a.id === "caseUp")?.group).toBe("Oblikovanje");
    expect(writable.find((a) => a.id === "find")?.group).toBe("Uz tekst");
    const locked = paletteActions(editorWith(false), () => {});
    const groupsOf = (list: typeof writable) => new Set(list.map((a) => a.group));
    expect(groupsOf(locked).size).toBeLessThan(groupsOf(writable).size);
    expect(groupsOf(locked)).not.toContain("Pisanje");
  });

  it("finds a command whatever the diacritics: caslova, Velika, đ as d", () => {
    const actions = paletteActions(editorWith(true), () => {});
    const found = (q: string) => visibleCommands(actions, q, []).map((c) => c.id);
    expect(found("odabir")).toContain("caseUp");
    expect(found("VELIKA SLOVA")).toContain("caseUp");
    expect(found("pocetno")).toContain("caseFirst");
    expect(found("Početno")).toContain("caseFirst");
    expect(fold("Đakovo")).toBe(fold("dakovo"));
    expect(found("zzzzqq")).toEqual([]);
    expect([...new Set(visibleCommands(actions, "odabir", []).map((c) => c.group))]).toEqual(["Oblikovanje"]);
  });
});
