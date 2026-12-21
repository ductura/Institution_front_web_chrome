// @vitest-environment jsdom
// ED-NOV-12: phrases by discipline and language, and the static list of language traps. Invented text.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import {
  DISCIPLINES, insertPhrase, LANGUAGE_TRAPS, languageTrapsFor, PHRASE_GROUPS, phraseGroupsFor, phraseLanguage,
} from "./phrases";

const names = PHRASE_GROUPS.map((g) => g.name);

describe("Fraze po jeziku i disciplini (ED-NOV-12)", () => {
  it("reads the language of a lang tag and keeps Croatian for everything else", () => {
    expect(["en", "en-GB", " EN_us ", "de", "de-AT"].map(phraseLanguage)).toEqual(["en", "en", "en", "de", "de"]);
    expect(["hr", "hr-HR", "fr", "eng", "", "-", null, undefined].map(phraseLanguage)).toEqual(Array(8).fill("hr"));
  });

  it("leaves the Croatian list as it is, with or without a discipline", () => {
    expect(phraseGroupsFor("hr", "technical")).toBe(PHRASE_GROUPS);
    expect(phraseGroupsFor(undefined)).toBe(PHRASE_GROUPS);
  });

  it("gives English and German the same groups and adds only a known discipline", () => {
    for (const tag of ["en", "de"]) {
      expect(phraseGroupsFor(tag).map((g) => g.name)).toEqual(names);
      for (const unknown of [null, "", "law", "toString", "__proto__"]) expect(phraseGroupsFor(tag, unknown)).toHaveLength(names.length);
      for (const discipline of DISCIPLINES) {
        expect(phraseGroupsFor(tag, discipline.id).map((g) => g.name)).toEqual([...names, discipline.name]);
      }
    }
    expect(phraseGroupsFor("en")[0]!.phrases[0]).toBe("The aim of this paper is to …");
    expect(phraseGroupsFor("de")[0]!.phrases[0]).toBe("Ziel dieser Arbeit ist es, …");
  });

  it("puts every foreign phrase into the text and selects its first …", () => {
    for (const tag of ["en", "de"]) {
      const phrases = [...phraseGroupsFor(tag), ...DISCIPLINES.map((d) => phraseGroupsFor(tag, d.id).at(-1)!)].flatMap((g) => g.phrases);
      expect(new Set(phrases).size).toBe(phrases.length);
      for (const phrase of phrases) {
        const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2() });
        expect(insertPhrase(editor, phrase)).toBe(true);
        expect(editor.state.doc.textContent).toBe(phrase);
        const { from, to } = editor.state.selection;
        if (phrase.includes("…")) expect(editor.state.doc.textBetween(from, to)).toBe("…");
        editor.destroy();
      }
    }
  });

  it("reminds of traps only while writing in English or German", () => {
    expect(languageTrapsFor("en-GB")).toBe(LANGUAGE_TRAPS.en);
    expect(languageTrapsFor("de")).toBe(LANGUAGE_TRAPS.de);
    for (const tag of ["hr", "fr", null, undefined]) expect(languageTrapsFor(tag)).toEqual([]);
    for (const list of Object.values(LANGUAGE_TRAPS)) expect(new Set(list.map((t) => t.trap)).size).toBe(list.length);
  });
});
