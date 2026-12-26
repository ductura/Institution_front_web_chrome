import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { DecorationSet } from "@tiptap/pm/view";
import { describe, expect, it } from "vitest";
import { createEditorExtensionsV5 } from "@/editor";
import { noHyphen, noHyphenKey } from "./no-hyphen";

const schema = getSchema(createEditorExtensionsV5());
const p = (text: string) => schema.node("paragraph", null, text ? [schema.text(text)] : []);
const stateOf = (...texts: string[]) =>
  EditorState.create({ doc: schema.node("doc", null, texts.map(p)), plugins: [noHyphen()] });
const words = (state: EditorState, set = noHyphenKey.getState(state)!.set) =>
  set.find().map((d) => state.doc.textBetween(d.from, d.to));

describe("names and abbreviations are not hyphenated", () => {
  it("marks words with a capital of five letters or more, and nothing else", () => {
    expect(words(stateOf("Prema Horvatu i UNESCO izvješću, Ana piše o eSTUDENT udruzi.")))
      .toEqual(["Prema", "Horvatu", "UNESCO", "eSTUDENT"]);
  });

  it("follows an edit and leaves other paragraphs as they were", () => {
    let state = stateOf("Zagreb je grad.", "Split je grad.");
    state = state.apply(state.tr.insertText("Rijeka i ", 1));
    expect(words(state)).toEqual(["Rijeka", "Zagreb", "Split"]);
    state = state.apply(state.tr.delete(1, 10));
    expect(words(state)).toEqual(["Zagreb", "Split"]);
  });

  it("leaves the word being typed alone, and a click changes nothing", () => {
    const shown = (state: EditorState) => {
      const plugin = state.plugins[0]!;
      return words(state, plugin.props.decorations!.call(plugin, state) as DecorationSet);
    };
    let state = stateOf("Zagreb i ");
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3)));
    expect(shown(state)).toEqual(["Zagreb"]);
    state = state.apply(state.tr.insertText("Varaždin", 10));
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 18)));
    state = state.apply(state.tr.insertText("u", 18));
    expect(shown(state)).toEqual(["Zagreb"]);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3)));
    expect(shown(state)).toEqual(["Zagreb"]);
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 19)));
    state = state.apply(state.tr.insertText(" "));
    expect(shown(state)).toEqual(["Zagreb", "Varaždinu"]);
  });
});
