// @vitest-environment jsdom
// GR-107: beside an unfinished work the student may say what is missing and why. It never holds the submission, it is
// added only on the server's note, and typed text that was not added is said again before sending. Invented data only.
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { NoteAdded } from "../../../../../../../src/components/predaja/NoteDialog.tsx";
import { summaryText } from "../summary/messages.hr";
import MissingNote, { NO_MISSING, unsentMissing, type MissingState } from "./MissingNote";
import { missingNoteText as t } from "./missing-note.hr";

const saveNote = vi.fn<(local: unknown, assignmentId: string, text: string) => Promise<NoteAdded>>();
vi.mock("../../../../../../../src/components/predaja/BeforeSubmit.tsx", () => ({ saveNote: (...a: [unknown, string, string]) => saveNote(...a) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEXT = "Nema trećeg poglavlja, anketa još traje.";
const NOTE = { id: "00000000-0000-4000-8000-00000000a001", text: TEXT, createdAt: "2026-11-20T10:00:00.000Z" };

let root: Root | null = null;
let state: MissingState = NO_MISSING;
let toggle: (shown: boolean) => void = () => undefined;
beforeEach(() => { saveNote.mockReset(); state = NO_MISSING; });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function Owner({ online }: { online: boolean }) {
  const [now, setNow] = useState(NO_MISSING);
  const [shown, setShown] = useState(true);
  state = now;
  toggle = setShown;
  return shown ? h(MissingNote, { assignmentId: "zadatak-1", online, state: now, onState: setNow }) : null;
}
const show = (online = true) => act(async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  root.render(h(Owner, { online }));
});
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text);
const field = () => document.querySelector("textarea");
const click = (text: string) => act(async () => { button(text)!.click(); await new Promise((r) => setTimeout(r, 0)); });
const type = (text: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
  field()!.dispatchEvent(new Event("input", { bubbles: true }));
});

describe("what is missing and why (GR-107)", () => {
  it("offers the text, says that it does not hold the submission and who reads it", async () => {
    await show();
    expect(field()).toBeNull();
    await click(t.open);
    expect(document.activeElement).toBe(field());
    expect(document.body.textContent).toContain(t.hint);
    expect(document.body.textContent).toContain(t.seenBy);
  });

  it("is shown as added only on the server's note, and the focus goes back to its button", async () => {
    saveNote.mockResolvedValue({ kind: "added", note: NOTE });
    await show();
    await click(t.open);
    await type(` ${TEXT} `);
    expect(unsentMissing(state)).toBe(true);
    expect(document.body.textContent).not.toContain(t.added);
    await click(summaryText.notes.add);
    expect(saveNote.mock.calls.map(([, id, text]) => [id, text])).toEqual([["zadatak-1", TEXT]]);
    expect(document.querySelector('[role="status"]')?.textContent).toBe(t.added);
    expect(document.querySelector("li")?.textContent).toBe(TEXT);
    expect(unsentMissing(state)).toBe(false);
    expect(document.activeElement).toBe(button(t.again));
  });

  it.each<NoteAdded>([{ kind: "nepoznato" }, { kind: "session-expired" }])("keeps the text when it was not added ($kind)", async (answer) => {
    saveNote.mockResolvedValue(answer);
    await show();
    await click(t.open);
    await type(TEXT);
    await click(summaryText.notes.add);
    expect(document.querySelector('[role="alert"]')).not.toBeNull();
    expect(document.body.textContent).not.toContain(t.added);
    expect(field()?.value).toBe(TEXT);
    expect(unsentMissing(state)).toBe(true);
  });

  it("keeps the typed text while the window is left and opened again", async () => {
    await show();
    await click(t.open);
    await type(TEXT);
    await act(async () => { toggle(false); });
    expect(field()).toBeNull();
    await act(async () => { toggle(true); });
    expect(field()?.value).toBe(TEXT);
  });

  it("an answer that comes after the window was left clears the sent text, but not another one typed meanwhile", async () => {
    const answers: ((answer: NoteAdded) => void)[] = [];
    saveNote.mockImplementation(() => new Promise((resolve) => { answers.push(resolve); }));
    await show();
    await click(t.open);
    await type(TEXT);
    await click(summaryText.notes.add);
    await act(async () => { toggle(false); });
    await act(async () => { toggle(true); });
    await type("Nedostaje i popis slika.");
    await act(async () => { answers[0]!({ kind: "added", note: NOTE }); });
    expect(state.added).toEqual([NOTE]);
    expect(state.draft).toBe("Nedostaje i popis slika.");
    expect(field()?.value).toBe("Nedostaje i popis slika.");
  });

  it("Odustani drops the text; without a connection nothing is sent", async () => {
    await show(false);
    await click(t.open);
    expect(document.body.textContent).toContain(summaryText.notes.offline);
    expect(button(summaryText.notes.add)?.getAttribute("aria-disabled")).toBe("true");
    await type(TEXT);
    await click(summaryText.notes.add);
    await click(summaryText.notes.cancel);
    expect(unsentMissing(state)).toBe(false);
    expect(saveNote).not.toHaveBeenCalled();
  });
});
