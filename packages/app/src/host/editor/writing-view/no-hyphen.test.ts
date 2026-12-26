import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { createEditorExtensionsV5 } from "@/editor";
import { noHyphen, noHyphenKey } from "./no-hyphen";

const schema = getSchema(createEditorExtensionsV5());
const p = (text: string) => schema.node("paragraph", null, text ? [schema.text(text)] : []);
const stateOf = (...texts: string[]) =>
  EditorState.create({ doc: schema.node("doc", null, texts.map(p)), plugins: [noHyphen()] });
const words = (state: EditorState, set = noHyphenKey.getState(state)!) =>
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

  it("leaves the word at the caret alone while it is typed", () => {
    let state = stateOf("Zagreb i Varaždin");
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, state.doc.content.size - 1)));
    const plugin = state.plugins[0]!;
    const shown = plugin.props.decorations!.call(plugin, state) as ReturnType<typeof noHyphenKey.getState>;
    expect(words(state, shown)).toEqual(["Zagreb"]);
  });
});
