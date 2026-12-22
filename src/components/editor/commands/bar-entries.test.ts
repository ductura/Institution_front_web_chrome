// @vitest-environment jsdom
// ED-OGL-TRAKA: what the tool row offers "Svi alati" stands in the sample's groups, once, and nothing of it is lost.
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import type { MoreEntry } from "../../../../packages/app/src/host/editor/toolbar/more-entries";

import { toolSections } from "./all-tools-logic";
import { withBarEntries } from "./bar-entries";
import { sampleTitle } from "./command-glyphs";
import { offerDialog } from "./dialog-request";
import { editorCommandsHr } from "./messages.hr";
import { paletteActions } from "./palette";
import { PALETTE_GROUPS } from "./palette-groups";

const write = () => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: true, content: {
  type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Probni tekst." }] }] } });

// What the row offers with the caret in the text, nothing selected (ToolbarBehaviour readMore).
const ROW: [string, string][] = [["marker", "Marker"], ["numberedList", "Numerirani popis"], ["strike", "Precrtano"], ["sub", "Indeks"], ["sup", "Eksponent"],
  ["clean", "Ukloni oblikovanje"], ["row:comment", "Komentar"], ["row:hole", "Mjesto za provjeru"], ["row:marks", "Oznake"], ["row:convert", "Uredi"],
  ["row:counter:cntCmt", "Otvoreni komentari: 2"], ["row:send", "Pošalji mentoru"], ["row:find", "Traži"], ["row:view", "Prikaz"], ["row:export", "Izvezi"],
  ["row:commands", "Naredbe"], ["row:help", "Pomoć"], ["phone:words", "2 riječi"], ["reading-settings", "Prikaz i čitanje"], ["customise", "Prilagodi alatnu traku"]];

let ran: string[] = [];
const row = (): MoreEntry[] => ROW.map(([id, label]) => ({ id, label, run: () => { ran.push(id); } }));
const merged = (editor = write()) => withBarEntries(paletteActions(editor, () => {}, () => {}), row(), editorCommandsHr.palette);
const titled = () => merged().map((action) => ({ ...action, label: sampleTitle(action.id, action.label) }));

beforeEach(() => { ran = []; vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("Svi alati with the tool row's entries", () => {
  it("has the sample's groups only: no Alatna traka and no Naredbe", () => {
    const offs = (["findReplace", "reading"] as const).map((name) => offerDialog(name));
    try {
      const titles = toolSections(titled(), "", [], "Nedavno").map((section) => section.title);
      expect(titles.filter((title) => !(PALETTE_GROUPS as readonly string[]).includes(title))).toEqual([]);
    } finally { offs.forEach((off) => off()); }
  });

  it("puts Komentiraj in Uz tekst and Indeks, Eksponent and Ukloni oblikovanje in Oblikovanje, once each", () => {
    const actions = titled();
    for (const [label, group] of [["Komentiraj", "Uz tekst"], ["Indeks", "Oblikovanje"], ["Eksponent", "Oblikovanje"], ["Ukloni oblikovanje", "Oblikovanje"]]) {
      expect(actions.filter((action) => action.label === label).map((action) => action.group), label).toEqual([group]);
    }
    expect(actions.some((action) => action.label === "Komentar")).toBe(false);
  });

  it("lists no command of the row twice", () => {
    const actions = titled();
    for (const id of ["marker", "numberedList", "strike", "sub", "row:comment", "row:hole", "row:find", "row:export", "customise"]) {
      expect(actions.some((action) => action.id === `bar:${id}`), id).toBe(false);
    }
  });

  it("runs through the row where the palette's own command waits for a selection", () => {
    const actions = merged();
    for (const [id, from] of [["comment", "row:comment"], ["sample:sub", "sub"], ["sample:sup", "sup"], ["sample:clean", "clean"]] as const) {
      const action = actions.find((candidate) => candidate.id === id)!;
      expect(action.disabled, id).toBe(false);
      ran = [];
      action.run!();
      vi.runAllTimers();
      expect(ran, id).toEqual([from]);
    }
  });

  it("loses nothing: an entry only the row has stands in a sample group and runs", () => {
    const actions = merged();
    for (const [id, group] of [["row:marks", "Pisanje"], ["row:convert", "Oblikovanje"], ["row:view", "Pogled"], ["row:send", "Rad"], ["row:counter:cntCmt", "Uz tekst"], ["row:help", "Pogled"]] as const) {
      const action = actions.find((candidate) => candidate.id === `bar:${id}`);
      expect(action?.group, id).toBe(group);
      ran = [];
      action!.run!();
      vi.runAllTimers();
      expect(ran).toEqual([id]);
    }
    // The button that opens this very window is not a command in it.
    expect(actions.some((action) => action.id === "bar:row:commands")).toBe(false);
  });

  it("keeps a command that runs in the palette as it is when the row has it disabled", () => {
    const own = [{ id: "undo", label: "Poništi", group: "Oblikovanje", disabled: false, run: vi.fn() }];
    expect(withBarEntries(own, [{ id: "undo", label: "Poništi", disabled: true, run: () => {} }], "Naredbe")).toEqual(own);
  });
});
