// @vitest-environment jsdom
// Uredjivac-paneli "Za konzultacije": one record with the help beside a chapter and with "Priprema za konzultacije".
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { allQuestions, EMPTY_NOTES, loadNotes, notesKey, saveNotes, withQuestionAdded } from "../assist/work-notes";
import { ConsultQuestions } from "./ConsultQuestions";
import { mentorWindowsHr } from "./mentor-windows/messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = mentorWindowsHr.questions;
const WORK = "izmisljeni-rad";
let root: Root | null = null;
const host = document.createElement("div");
beforeEach(() => { localStorage.clear(); document.body.append(host); });
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); vi.restoreAllMocks(); });
const mount = () => { root = createRoot(host); act(() => root!.render(h(ConsultQuestions, { workId: WORK }))); };
const field = () => host.querySelector("input")!;
const enter = (text: string) => act(() => {
  field().value = text;
  field().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
});
const kept = () => allQuestions(loadNotes(localStorage, WORK));
const shown = () => [...host.querySelectorAll("li > span")].map((s) => s.textContent);

describe("ConsultQuestions", () => {
  it("shows a chapter's question, adds one for the whole work and removes either", () => {
    saveNotes(localStorage, WORK, withQuestionAdded(EMPTY_NOTES, "poglavlje-1", "Koliko izvora treba?", "a"));
    mount();
    enter("  Smijem li promijeniti naslov? ");
    expect(shown()).toEqual(["Koliko izvora treba?", "Smijem li promijeniti naslov?"]);
    expect(kept()).toEqual(shown());
    expect(field().value).toBe("");
    act(() => host.querySelector<HTMLButtonElement>("li > button")!.click());
    expect(kept()).toEqual(["Smijem li promijeniti naslov?"]);
    expect(document.activeElement).toBe(field());
  });

  it("keeps the text in the field and says so when the device refuses to save", () => {
    mount();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
    enter("Pitanje");
    expect(field().value).toBe("Pitanje");
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.notSaved);
    expect(localStorage.getItem(notesKey(WORK))).toBeNull();
  });

  it("adds nothing for an empty line", () => {
    mount();
    enter("   ");
    expect(shown()).toEqual([]);
  });
});
