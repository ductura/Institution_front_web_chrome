// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensionsV2, NO_OBSERVATION, sourceOfChange } from "@/editor";

import { DISCIPLINES, insertPhrase, LANGUAGE_TRAPS, PHRASE_GROUPS, phraseGroupsFor } from "./phrases";
import { PhrasesDialog } from "./PhrasesDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

function choose(select: HTMLSelectElement, value: string) {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

it("switches the discipline and the reminders together, keeping a valid group on return to Croatian", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const picks: string[] = [];
  try {
    act(() => { root.render(<PhrasesDialog group={4} onClose={() => {}} onPick={(p) => picks.push(p)} />); });
    const language = host.querySelector("select")!;
    const first = () => host.querySelector<HTMLButtonElement>("li button")!;
    expect(first().textContent).toBe(PHRASE_GROUPS[4]!.phrases[0]);
    for (const tag of ["en", "de"] as const) {
      choose(language, tag);
      expect(host.textContent).toContain(LANGUAGE_TRAPS[tag][0]!.advice);
      expect(host.textContent).not.toContain(LANGUAGE_TRAPS[tag === "en" ? "de" : "en"][0]!.advice);
      const field = host.querySelectorAll("select")[1]!;
      for (const discipline of DISCIPLINES) {
        choose(field, discipline.id);
        expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe(discipline.name);
        expect(first().lang).toBe(tag);
        expect(first().textContent).toBe(phraseGroupsFor(tag, discipline.id).at(-1)!.phrases[0]);
      }
    }
    expect(picks).toEqual([]);
    act(() => { first().click(); });
    expect(picks).toEqual(["Eingeschlossen wurden Patientinnen und Patienten, die …"]);
    choose(language, "hr");
    expect(host.querySelectorAll("select")).toHaveLength(1);
    expect(host.textContent).not.toContain(LANGUAGE_TRAPS.de[0]!.trap);
    expect(first().textContent).toBe(PHRASE_GROUPS[0]!.phrases[0]);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("recognises only exact catalogue phrases as app changes", () => {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2() });
  try {
    const seen: Transaction[] = [];
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
    for (const phrase of ["The aim of this paper is to …", "Das System wurde entwickelt, um …"]) {
      seen.length = 0;
      expect(insertPhrase(editor, phrase)).toBe(true);
      expect(seen.length).toBeGreaterThan(0);
      expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBeNull();
    }
    seen.length = 0;
    expect(insertPhrase(editor, "The aim of this paper is to test this.")).toBe(true);
    expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBe("unknown_input");
  } finally {
    editor.destroy();
  }
});
