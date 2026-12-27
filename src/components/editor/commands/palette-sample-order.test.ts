// @vitest-environment jsdom
// SVI-ALATI: every tool of the palette stands once in "Svi alati", under a tab, with a sentence and a button of its own;
// entries the page cannot run stay listed, disabled with a reason.
import { Editor } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";
import { offerToolbarAction } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { OPEN_PANEL_EVENT } from "../layout-prefs/open-panel";
import { REVEAL_SECTION_EVENT } from "../layout-prefs/reveal-section";
import { takeConsult } from "../../../../packages/app/src/host/editor/right/consult-request";
import { IMPORT_SOURCES_REQUEST, SYNC_SOURCES_REQUEST } from "../../../../packages/app/src/host/editor/sources-mention/new-source-request";
import { panelSettingsOffered, requestPanelSettings } from "../layout-prefs/panel-settings-request";

import { toolSections } from "./all-tools-logic";
import { commandGlyph, sampleTitle } from "./command-glyphs";
import { offerDialog } from "./dialog-request";
import { paletteActions } from "./palette";
import { GROUP, SAME } from "./bar-entries";
import { COMMAND_GROUP } from "./palette-groups";
import { SAMPLE_COMMANDS, sampleEntryId } from "./sample-commands";
import { TOOL_ABOUT } from "./tool-about";
import { toolKey } from "./tool-key";
import { TOOL_SHELVES, TOOL_TABS, type ToolTab } from "./tool-tabs";

function writable() {
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: true, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Probni tekst." }] }] } });
}

function sections() {
  const actions = paletteActions(writable(), () => {}).map((a) => ({ ...a, label: sampleTitle(a.id, a.label) }));
  return { actions, sections: toolSections(actions, { query: "", recentTitle: "", bestTitle: "" }) };
}

describe("Svi alati", () => {
  it("loses no tool: every one stands once, in one tab, and the tabs together hold what Sve does", () => {
    const { actions, sections: all } = sections();
    const keys = [...new Set(actions.filter((a) => !a.searchOnly).map((a) => toolKey(a.id)))].sort();
    const listed = (tab?: ToolTab) => toolSections(actions, { query: "", tab, recentTitle: "", bestTitle: "" }).flatMap((section) => section.items.map((item) => toolKey(item.id)));
    expect(all.flatMap((section) => section.items.map((item) => toolKey(item.id))).sort()).toEqual(keys);
    expect(TOOL_TABS.filter((tab) => tab.id !== "sve").flatMap((tab) => listed(tab.id)).sort()).toEqual(keys);
    expect(keys.length).toBeGreaterThan(100);
    // Every name of the sample is still there.
    const labels = new Set(actions.map((a) => a.label));
    // NAR-4: a command the sample names otherwise is listed under the one name of the command.
    for (const entry of SAMPLE_COMMANDS) expect(labels, entry.name).toContain(sampleTitle(entry.ours ?? "", entry.name));
  });

  it("knows the place, the sentence and the button of every tool the palette may ever list", () => {
    const placed = TOOL_SHELVES.flatMap((shelf) => shelf.keys);
    expect(new Set(placed).size).toBe(placed.length);
    const every = [...Object.keys(COMMAND_GROUP), ...SAMPLE_COMMANDS.map(sampleEntryId), ...sections().actions.filter((a) => !a.searchOnly).map((a) => a.id),
      ...Object.keys(GROUP).filter((id) => !(id in SAME)).map((id) => `bar:${id}`)].map(toolKey);
    for (const id of new Set(every)) {
      expect(placed, id).toContain(id);
      expect(TOOL_ABOUT[id]?.[0], id).toMatch(/^\p{Lu}.*\.$/u);
      expect(TOOL_ABOUT[id]?.[1], id).toBeTruthy();
    }
    expect(Object.keys(TOOL_ABOUT).filter((id) => !placed.includes(id))).toEqual([]);
  });

  it("never fakes an entry: what cannot run is disabled with a reason, and each sample entry has its own glyph", () => {
    const { actions } = sections();
    const samples = actions.filter((a) => a.id.startsWith("sample:"));
    expect(samples.length).toBeGreaterThan(0);
    for (const a of samples) {
      if (a.disabled || !a.run) expect(a.hint, a.id).toBeTruthy();
      expect(commandGlyph(a.id), a.id).not.toBe(commandGlyph("unknown-id"));
      expect(`${a.label} ${a.hint ?? ""}`).not.toMatch(new RegExp(["·|izmi", "šljen"].join(""), "i"));
    }
    expect(actions.find((a) => a.id === "sample:bookmark")?.disabled).toBe(false);
    expect(actions.find((a) => a.id === "sample:duplicate")?.disabled).toBe(true);
    expect(actions.find((a) => a.id === "sample:variant")?.disabled).toBe(false);
  });

  it("gives the two conversions an icon, not the plain circle", () => {
    for (const id of ["convert", "toTable"]) expect(commandGlyph(id), id).not.toBe(commandGlyph("unknown-id"));
  });

  it("keeps the sample entries out of a read-only work", () => {
    const locked = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: false });
    expect(paletteActions(locked, () => {}).some((a) => a.id.startsWith("sample:"))).toBe(false);
  });

  it("opens the overviews of the open work once their dialog is on the page (ED-OGL-3b)", () => {
    const find = (id: string) => paletteActions(writable(), () => {}).find((a) => a.id === `sample:${id}`);
    expect(find("outline")?.disabled).toBe(true);
    const off = offerDialog("oglViews");
    try {
      for (const id of ["outline", "seams", "terms", "holes"]) {
        expect(find(id)?.disabled, id).toBeFalsy();
        expect(find(id)?.run, id).toBeTypeOf("function");
      }
    } finally { off(); }
  });

  it("wires the plan, consultation records, goal and stash to the panels that already hold them (ED-OGL-3b)", () => {
    vi.useFakeTimers();
    const find = (id: string) => paletteActions(writable(), () => {}).find((a) => a.id === `sample:${id}`);
    const heard: string[] = [];
    const panel = (e: Event) => heard.push(`panel:${String((e as CustomEvent<unknown>).detail)}`);
    const section = (e: Event) => heard.push(`section:${(e as CustomEvent<{ id: string }>).detail.id}`);
    document.addEventListener(OPEN_PANEL_EVENT, panel);
    document.addEventListener(REVEAL_SECTION_EVENT, section);
    try {
      for (const id of ["plan", "minutes", "planner", "library"]) {
        expect(find(id)?.disabled, id).toBeFalsy();
        find(id)?.run?.();
      }
      vi.runAllTimers();
    } finally {
      vi.useRealTimers();
      document.removeEventListener(OPEN_PANEL_EVENT, panel);
      document.removeEventListener(REVEAL_SECTION_EVENT, section);
    }
    expect(heard).toEqual(["panel:comments", "panel:work", "section:progress", "section:stash"]);
  });

  it("opens the windows the page holds: export, reading aloud, the plan, the records, the literature check, the structure", () => {
    vi.useFakeTimers();
    const asked: string[] = [];
    const dialog = (e: Event) => { asked.push(String((e as CustomEvent<unknown>).detail)); e.preventDefault(); };
    const sync = (e: Event) => { asked.push("sync"); e.preventDefault(); };
    const panels: unknown[] = [];
    const panel = (e: Event) => panels.push((e as CustomEvent<unknown>).detail);
    document.addEventListener("ductura:editor-dialog", dialog);
    document.addEventListener("ductura:toolbar-palette-request", dialog);
    document.addEventListener(SYNC_SOURCES_REQUEST, sync);
    document.addEventListener(OPEN_PANEL_EVENT, panel);
    const off = [offerDialog("export"), offerDialog("readAloud"), offerDialog("plan"), offerToolbarAction("structure")];
    try {
      const run = (id: string) => paletteActions(writable(), () => {}).find((a) => a.id === `sample:${id}`)?.run?.();
      for (const id of ["export", "readAloud", "plan", "bibliography", "structure", "minutes"]) run(id);
      vi.runAllTimers();
    } finally {
      off.forEach((withdraw) => withdraw());
      vi.useRealTimers();
      document.removeEventListener("ductura:editor-dialog", dialog);
      document.removeEventListener("ductura:toolbar-palette-request", dialog);
      document.removeEventListener(SYNC_SOURCES_REQUEST, sync);
      document.removeEventListener(OPEN_PANEL_EVENT, panel);
    }
    expect(asked).toEqual(["export", "readAloud", "plan", "sync", "structure"]);
    expect(panels).toEqual(["comments", "sources", "work"]);
    expect(takeConsult()).toBe("records");
  });

  it("opens the toolbar dialogs for changes since the last submission and the citation style only while the toolbar is there", () => {
    const find = (id: string) => paletteActions(writable(), () => {}).find((a) => a.id === `sample:${id}`);
    expect(find("changes")?.disabled).toBe(true);
    expect(find("citationStyle")?.disabled).toBe(true);
    const offDiff = offerToolbarAction("diff");
    const offCite = offerToolbarAction("citation");
    try {
      expect(find("changes")?.disabled).toBeFalsy();
      expect(find("citationStyle")?.disabled).toBeFalsy();
    } finally { offDiff(); offCite(); }
  });
  it("opens the literature import and check through the Literatura panel and its list (ED-OGL-3b)", () => {
    vi.useFakeTimers();
    const find = (id: string) => paletteActions(writable(), () => {}).find((a) => a.id === `sample:${id}`);
    const heard: string[] = [];
    const panel = (e: Event) => heard.push(`panel:${String((e as CustomEvent<unknown>).detail)}`);
    const imp = (e: Event) => { e.preventDefault(); heard.push("import"); };
    document.addEventListener(OPEN_PANEL_EVENT, panel);
    document.addEventListener(IMPORT_SOURCES_REQUEST, imp);
    try {
      expect(find("importBib")?.disabled).toBeFalsy();
      expect(find("bibliography")?.disabled).toBeFalsy();
      find("importBib")?.run?.();
      find("bibliography")?.run?.();
      vi.runAllTimers();
    } finally {
      vi.useRealTimers();
      document.removeEventListener(OPEN_PANEL_EVENT, panel);
      document.removeEventListener(IMPORT_SOURCES_REQUEST, imp);
    }
    expect(heard).toEqual(["panel:sources", "import", "panel:sources"]);
  });

  it("offers Sadržaj i komentari only while the left panel settings are on the page", () => {
    const find = () => paletteActions(writable(), () => {}).find((a) => a.id === "sample:rowParts");
    expect(panelSettingsOffered("left")).toBe(false);
    expect(find()?.disabled).toBe(true);
    expect(requestPanelSettings("left")).toBe(false);
  });
});
