import { describe, expect, it } from "vitest";

import { insertBlocksHr } from "../insert-blocks/messages.hr";
import { textMenuEntries, type MenuContext } from "./context-menu-model";
import { toolbarBehaviourHr as t } from "./messages.hr";
import { withOffReasons, type OffContext } from "./off-reasons";

const writing: OffContext = { writable: true, hasSelection: true, inQuote: false, academic: true };
const off = (id: string, hint?: string) => ({ id, disabled: true, hint });
const hintOf = (id: string, c: Partial<OffContext>, hint?: string) => withOffReasons([off(id, hint)], { ...writing, ...c })[0]!.hint;

describe("IDE-R20: a menu entry that is off says why", () => {
  it("names the cause, in place of the description of the entry", () => {
    expect(hintOf("footnote", { academic: false }, "objašnjenje na dnu")).toBe(insertBlocksHr.disabledSchema);
    expect(hintOf("xref", { academic: false })).toBe(insertBlocksHr.disabledSchema);
    expect(hintOf("stash", { hasSelection: false }, "označeni tekst")).toBe(t.offSelect);
    expect(hintOf("toQuote", { inQuote: true })).toBe(t.offInQuote);
    expect(hintOf("fromQuote", { inQuote: false })).toBe(t.offNotQuote);
    expect(hintOf("read-selection", { writable: false, hasSelection: false })).toBe(t.offSelect);
    expect(hintOf("table", { writable: false })).toBe(t.offReadOnly);
  });

  it("leaves its own reason, the pending mark, entries that are on and headings as they are", () => {
    expect(hintOf("table", {}, "Tablica nije dostupna.")).toBe("Tablica nije dostupna.");
    expect(hintOf("cite", { writable: false }, t.menuUnavailable)).toBe(t.menuUnavailable);
    const rows = [{ kind: "heading", label: "Uredi" }, { id: "find", disabled: false, hint: "Ctrl+F" }];
    expect(withOffReasons(rows, { ...writing, writable: false })).toEqual(rows);
  });

  it("gives every entry of the right-click menu that is off a reason", () => {
    const base: MenuContext = { role: "student", editable: true, hasSelection: true, canComment: false, footnote: false, inQuote: true };
    for (const c of [base, { ...base, role: "teacher" as const, hasSelection: false }, { ...base, role: "collaborator" as const, hasSelection: false }]) {
      const gone = (textMenuEntries(c) ?? []).filter((e) => e.kind === "item" && e.disabled);
      expect(gone.length).toBeGreaterThan(0);
      for (const entry of gone) expect(entry).toMatchObject({ hint: expect.any(String) });
    }
  });
});
