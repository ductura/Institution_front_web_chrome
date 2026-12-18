// @vitest-environment jsdom
// ED-OGL-3: "Svi alati" for a student writing a work lists every group as the sample's palette does: its names, in its
// order, ours without a sample place after them; entries the page cannot run stay listed, disabled with a reason.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { toolSections } from "./all-tools-logic";
import { commandGlyph, sampleTitle } from "./command-glyphs";
import { offerDialog } from "./dialog-request";
import { paletteActions } from "./palette";
import { PALETTE_GROUPS } from "./palette-groups";
import { SAMPLE_COMMANDS } from "./sample-commands";

function writable() {
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable: true, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Probni tekst." }] }] } });
}

function sections() {
  const actions = paletteActions(writable(), () => {}).map((a) => ({ ...a, label: sampleTitle(a.id, a.label) }));
  return { actions, sections: toolSections(actions, "", [], "Nedavno") };
}

const labelsOf = (group: string) => sections().sections.find((s) => s.title === group)?.items.map((c) => c.label) ?? [];

describe("Svi alati as the sample lists it (ED-OGL-3)", () => {
  it("lists Rad in the sample's order, our extras after", () => {
    const rad = labelsOf("Rad");
    expect(rad.slice(0, 11)).toEqual(["Novi rad", "Moji radovi", "Lekta", "Podaci o radu", "Zahtjevi fakulteta i nastavnika", "Povijest rada",
      "Usporedi predaje", "Izvoz rada", "Predaja rada", "Proba predaje", "Što vidi mentor?"]);
    expect(rad.length).toBeGreaterThan(11);
  });

  it("lists Pisanje in the sample's order, our headings after", () => {
    expect(labelsOf("Pisanje").slice(0, 9)).toEqual(["Stil i poravnanje", "Struktura", "Novo poglavlje", "Naslov i profil", "Redoslijed poglavlja",
      "Označi mjesto", "Spremi isječak", "Varijante odlomka", "Diktiranje"]);
  });

  it("opens every other group with the sample's entries, in its order and with its names", () => {
    // The sample's "Velika i mala slova" opens a case menu; ours in its place is one case command with its own name.
    const name = (entry: (typeof SAMPLE_COMMANDS)[number]) => (entry.id === "transform" ? "Promijeni odabir: VELIKA SLOVA" : entry.name);
    for (const group of PALETTE_GROUPS) {
      const expected = SAMPLE_COMMANDS.filter((entry) => entry.group === group).map(name);
      expect(labelsOf(group).slice(0, expected.length), group).toEqual(expected);
    }
  });

  it("never fakes an entry: what cannot run is disabled with a reason, and each sample entry has its own glyph", () => {
    const { actions } = sections();
    const samples = actions.filter((a) => a.id.startsWith("sample:"));
    expect(samples.length).toBeGreaterThan(0);
    for (const a of samples) {
      if (a.disabled || !a.run) expect(a.hint, a.id).toBeTruthy();
      expect(commandGlyph(a.id), a.id).not.toBe(commandGlyph("unknown-id"));
      expect(`${a.label} ${a.hint ?? ""}`).not.toMatch(/·|izmišljen/i);
    }
    expect(actions.find((a) => a.id === "sample:bookmark")?.disabled).toBe(true);
    expect(actions.find((a) => a.id === "sample:variant")?.disabled).toBe(false);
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
  });});
