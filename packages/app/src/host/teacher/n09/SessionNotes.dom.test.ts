// @vitest-environment jsdom
// R-52 and R-84 over the mounted session note panels. Invented text only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { NoteInput, NoteRow, NoteSendOutcome, NotesOutcome, SessionNotesPort } from "@/client/session-notes";

import { trackMessages as tm } from "./messages.hr";
import { SessionNote, SessionNotes, SessionNotesState } from "./SessionNotes";
import { sessionNotesMessages as t } from "./session-notes.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const at = { startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" };
const sessions = [{ number: 1, firstIndex: 0, lastIndex: 1, ...at }, { number: 2, firstIndex: 2, lastIndex: 2, ...at }];

/** Keeps what is sent as the server does; `answers` are given first, after or instead of the write. */
function memory(rows: NoteRow[] = [], answers: { written: boolean; outcome: NoteSendOutcome }[] = []) {
  const sent: NoteInput[] = [];
  let list: NotesOutcome["kind"] = "ok";
  const port: SessionNotesPort = {
    list: async () => (list === "ok" ? { kind: "ok", rows: [...rows] } : { kind: list }),
    send: async (_work, input) => {
      sent.push(input);
      const answer = answers.shift() ?? { written: true, outcome: { kind: "ok" } };
      if (answer.written) rows.push({ ...input, id: `n${rows.length + 1}`, at: "2026-10-20T09:00:00.000Z" });
      return answer.outcome;
    },
  };
  return { port, sent, rows, setList: (kind: NotesOutcome["kind"]) => { list = kind; } };
}
async function mount(port: SessionNotesPort, own: boolean) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(h(SessionNotes, {
    documentId: "ogledni-rad", sessions, own, port,
    children: sessions.map(({ number }) => h("section", { key: number, "data-session-panel": "" }, h(SessionNotesState), h(SessionNote, { session: number }))),
  })));
  return host;
}
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const press = (name: string) => act(async () => button(name).click());
const type = (text: string) => act(async () => {
  const field = document.querySelector("textarea")!;
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, text);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});
const save = () => press(t.save);
const note = (n: number, eventId: string, text: string, supersedes: string | null = null): NoteRow => ({ id: `n${n}`, eventId, text, supersedes, at: "2026-10-14T10:00:00.000Z" });

describe("the student's words beside a session", () => {
  it("lets the student write a note and choose a phase, and shows both once the server has them", async () => {
    const m = memory();
    const host = await mount(m.port, true);
    await press(t.actionOf(t.add, 2));
    expect(document.activeElement).toBe(document.querySelector("textarea"));
    expect((await axe.run(document.querySelector("dialog")!, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
    await type("Slažem argumente za drugo poglavlje.");
    await press(t.phases.writing);
    await save();
    expect(m.sent).toEqual([
      { eventId: "session-note/2", text: "Slažem argumente za drugo poglavlje.", supersedes: null }, { eventId: "session-phase/2", text: "Pisanje", supersedes: null },
    ]);
    expect(document.querySelector("dialog")).toBeNull();
    const rows = host.querySelectorAll("[data-session-panel]");
    expect(document.activeElement).toBe(button(t.actionOf(t.edit, 2)));
    expect(rows[1]!.textContent).toContain("Student o ovoj sesiji: PisanjeSlažem argumente za drugo poglavlje. (zapisano 20. 10. 2026.)");
    expect(rows[0]!.textContent).not.toContain("Student o ovoj sesiji");
  });

  it("shows the teacher the note, its day and what it replaced, and nothing to write with", async () => {
    const host = await mount(memory([note(1, "session-note/0", "Prva misao"), note(2, "session-note/0", "Uređujem uvod", "n1")]).port, false);
    const said = host.querySelectorAll("[data-session-note]");
    expect(said).toHaveLength(2);
    expect(said[0]!.textContent).toBe("Student o ovoj sesijiUređujem uvod (zapisano 14. 10. 2026.)Prijašnji zapisi: 1Prva misao (zapisano 14. 10. 2026.)");
    expect(said[0]!.querySelector("button")).toBeNull();
    expect(said[1]!.textContent).toBe(t.noNote);
  });

  it("does not write a note twice when the answer to the first send was lost", async () => {
    const m = memory([], [{ written: true, outcome: { kind: "unavailable" } }]);
    await mount(m.port, true);
    await press(t.actionOf(t.add, 1));
    await type("Tražim izvore.");
    await save();
    expect(document.querySelector("[role=alert]")!.textContent).toBe(t.failed.unavailable);
    await save();
    expect([m.sent.length, document.querySelector("dialog")]).toEqual([1, null]);
  });

  it("does not replace words written meanwhile in another tab before the student has seen them", async () => {
    const m = memory([note(1, "session-note/0", "Prva misao")]);
    await mount(m.port, true);
    await press(t.actionOf(t.edit, 1));
    m.rows.push(note(2, "session-note/0", "Iz druge kartice", "n1"));
    await type("Moja izmjena");
    await save();
    expect([m.sent, document.querySelector("[role=alert]")!.textContent]).toEqual([[], t.failed.changed]);
    expect(document.querySelector("[data-session-note]")!.textContent).toContain("Iz druge kartice");
    await save();
    expect([m.sent, document.querySelector("[role=alert]")!.textContent]).toEqual([[], t.failed.changed]);
  });

  it("asks before it closes over unsaved words, and closes at once when nothing was typed", async () => {
    await mount(memory().port, true);
    await press(t.actionOf(t.add, 2));
    await press(t.cancel);
    expect(document.querySelector("dialog")).toBeNull();
    await press(t.actionOf(t.add, 2));
    await type("Moja misao");
    await press(t.cancel);
    await press(tm.dialogGoOn);
    expect(document.activeElement).toBe(document.querySelector("textarea"));
    expect(document.querySelector("textarea")!.value).toBe("Moja misao");
    await press(tm.dialogClose);
    await press(tm.dialogDiscard);
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("asks for something to save, and does not pretend a note can be emptied", async () => {
    const m = memory([note(1, "session-note/0", "Prva misao")]);
    await mount(m.port, true);
    await press(t.actionOf(t.add, 2));
    await save();
    expect(document.querySelector("[role=alert]")!.textContent).toBe(t.empty);
    await press(t.cancel);
    await press(t.actionOf(t.edit, 1));
    await type(" ");
    await save();
    expect([document.querySelector("[role=alert]")!.textContent, m.sent]).toEqual([t.keep, []]);
  });

  it("says when the notes cannot be read and offers no way to write over them", async () => {
    const m = memory();
    m.setList("unavailable");
    const host = await mount(m.port, true);
    expect(host.querySelector("[role=status]")!.textContent).toBe(t.loadError);
    expect([host.querySelectorAll("[data-session-panel]").length, host.querySelector("[data-session-note]")]).toEqual([2, null]);
    m.setList("ok");
    await press(t.retry);
    expect(host.querySelector("[role=status]")).toBeNull();
    expect(button(t.actionOf(t.add, 1))).toBeDefined();
  });
});
