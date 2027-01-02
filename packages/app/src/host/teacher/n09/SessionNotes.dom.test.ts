// @vitest-environment jsdom
// R-52 and R-84 over the mounted session note panels. Invented text only.
import axe from "axe-core";
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import type { NoteInput, NoteRow, NoteSendOutcome, NotesOutcome, SessionNotesPort } from "@/client/session-notes";

import { trackMessages as tm } from "./messages.hr";
import { VerifiedPhaseActivity } from "./SessionPhases";
import { useStudentSubmissions, type StudentHistory } from "./submissions";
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
async function mount(port: SessionNotesPort, own: boolean, options: { closed?: boolean; onConflict?: () => void } = {}) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(h(SessionNotes, {
    documentId: "ogledni-rad", sessions, own, port, ...options,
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
    await press(t.phases.development);
    await save();
    expect(m.sent).toEqual([
      { eventId: "session-note/2", text: "Slažem argumente za drugo poglavlje.", supersedes: null }, { eventId: "session-phase/2", text: "Razrada", supersedes: null },
    ]);
    expect(document.querySelector("dialog")).toBeNull();
    const rows = host.querySelectorAll("[data-session-panel]");
    expect(document.activeElement).toBe(button(t.actionOf(t.edit, 2)));
    expect(rows[1]!.textContent).toContain("Slažem argumente za drugo poglavlje. (zapisano 20. 10. 2026.)");
    expect(rows[1]!.textContent).toContain("Razrada (zapisano 20. 10. 2026.)");
    expect(rows[0]!.textContent).not.toContain("Student o ovoj sesiji");
  });

  it("shows the teacher the note, its day and what it replaced, and nothing to write with", async () => {
    const host = await mount(memory([note(1, "session-note/0", "Prva misao"), note(2, "session-note/0", "Uređujem uvod", "n1")]).port, false);
    const said = host.querySelectorAll("[data-session-note]");
    expect(said).toHaveLength(2);
    expect(said[0]!.textContent).toBe("Student o ovoj sesijiUređujem uvod (zapisano 14. 10. 2026.)Prijašnji zapisi: 1Prva misao (zapisano 14. 10. 2026.)Faza rada, Segmenti 1–2Bez oznake");
    expect(said[0]!.querySelector("button")).toBeNull();
    expect(said[1]!.textContent).toBe(t.noNote + t.phase + ", " + t.segment(2) + t.noPhase);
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

describe("3-R05, a student's own choice", () => {
  it("keeps an old choice intact on note edits and preserves every correction and withdrawal for both readers", async () => {
    const m = memory([note(1, "session-phase/1", "Plan")]);
    const host = await mount(m.port, true);
    await press(t.actionOf(t.edit, 1));
    expect(button(t.previous("Plan")).getAttribute("aria-pressed")).toBe("true");
    await type("Čitam izvore.");
    await save();
    expect(m.sent.map(r => r.eventId)).toEqual(["session-note/0"]);
    for (const text of [t.phases.draft, t.phases.development, t.phases.revision, t.phases.final, t.noPhase]) {
      await press(t.actionOf(t.edit, 1));
      await press(text);
      await save();
    }
    expect(m.sent.slice(1).map(r => [r.eventId, r.supersedes])).toEqual(["n1", "n3", "n4", "n5", "n6"].map(id => ["session-phase/1", id]));
    const mine = host.querySelector("[data-phase-range]")!.textContent;
    for (const word of ["Plan", "Nacrt", "Razrada", "Revizija", "Završna", t.noPhase]) expect(mine).toContain(word);
    act(() => root!.unmount());
    const teacher = await mount(m.port, false);
    expect(teacher.querySelector("[data-phase-range]")!.textContent).toBe(mine);
    expect(teacher.querySelector("button")).toBeNull();
  });

  it("retains a typed draft after a 409 and refreshes the submission before any retry", async () => {
    let calls = 0;
    const m = memory([], [{ written: false, outcome: { kind: "changed" } }]);
    await mount(m.port, true, { onConflict: () => { calls++; } });
    await press(t.actionOf(t.add, 1));
    await type("Sačuvaj nacrt.");
    await press(t.phases.final);
    await save();
    expect(calls).toBe(1);
    expect(document.querySelector("textarea")!.value).toBe("Sačuvaj nacrt.");
    expect(document.querySelector("[role=alert]")!.textContent).toBe(t.failed.changed);
  });

  it("shows statements for a submitted work with no editing controls", async () => {
    const host = await mount(memory([note(1, "session-phase/0", "Pisanje")]).port, true, { closed: true });
    expect(host.textContent).toContain("Pisanje");
    expect(host.textContent).toContain(t.locked);
    expect(host.querySelector("button")).toBeNull();
  });

  it("rejects an unseen correction even when another tab restored the same words", async () => {
    const m = memory([note(1, "session-phase/0", "Nacrt")]);
    await mount(m.port, true);
    await press(t.actionOf(t.edit, 1));
    await press(t.phases.final);
    m.rows.push(note(2, "session-phase/0", "Revizija", "n1"), note(3, "session-phase/0", "Nacrt", "n2"));
    await save();
    expect(m.sent).toEqual([]);
    expect(document.querySelector("[role=alert]")!.textContent).toBe(t.failed.changed);
  });

  it("does not repeat a phase whose response was lost", async () => {
    const m = memory([], [{ written: true, outcome: { kind: "unavailable" } }]);
    await mount(m.port, true);
    await press(t.actionOf(t.add, 1));
    await press(t.phases.final);
    await save();
    await save();
    expect(m.sent).toHaveLength(1);
    expect(document.querySelector("dialog")).toBeNull();
  });

  it("edits a specific verified part without touching its neighbour and reconciles the whole work", async () => {
    const m = memory([note(1, "session-phase/0", "Razrada")]);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const activity = { total: 10, sessions: [
      { ...sessions[0]!, activeMinutes: 8, parts: [{ firstIndex: 0, lastIndex: 0, activeMinutes: 3 }, { firstIndex: 1, lastIndex: 1, activeMinutes: 5 }] },
      { ...sessions[1]!, activeMinutes: 2 },
    ] };
    await act(async () => root!.render(h(VerifiedPhaseActivity.Provider, { value: activity }, h(SessionNotes, {
      documentId: "ogledni-rad", sessions, own: true, port: m.port, children: h(SessionNote, { session: 1 }),
    }))));
    await press(t.actionOf(t.edit, 1));
    const picks = [...document.querySelectorAll("dialog button")].filter(b => b.textContent === t.phases.final);
    expect(picks).toHaveLength(2);
    await act(async () => (picks[1] as HTMLButtonElement).click());
    await save();
    expect(m.sent).toEqual([{ eventId: "session-phase/1", text: "Završna", supersedes: null }]);
    expect(host.querySelector('meter[aria-label="Razrada"]')?.getAttribute("value")).toBe("3");
    expect(host.querySelector('meter[aria-label="Završna"]')?.getAttribute("value")).toBe("5");
    expect(host.querySelector('meter[aria-label="Bez oznake"]')?.getAttribute("value")).toBe("2");
  });
});

it("removes the previous reader's words on a refused read before any send", async () => {
  const m = memory([note(1, "session-phase/0", "Dorada")]);
  const host = await mount(m.port, true);
  await press(t.actionOf(t.edit, 1));
  await press(t.phases.final);
  m.setList("forbidden");
  await save();
  expect(m.sent).toEqual([]);
  expect(host.textContent).not.toContain("Dorada");
  expect(host.querySelector("[data-session-note]")).toBeNull();
});

it("keeps all anchors after merging two ranges and only corrects the chosen one", async () => {
  const m = memory([note(1, "session-phase/0", "Plan"), note(2, "session-phase/1", "Revizija")]);
  const host = await mount(m.port, true);
  expect(host.textContent).toContain(t.ambiguous);
  await press(t.actionOf(t.edit, 1));
  await press(t.phases.final);
  await save();
  expect(m.sent).toEqual([{ eventId: "session-phase/0", supersedes: "n1", text: "Završna" }]);
  expect([...host.querySelectorAll("strong")].map(s => s.textContent)).toEqual(["Završna", "Revizija"]);
  expect(host.querySelector("details p")!.textContent).toContain("Plan");
});

it("restores A after B succeeded and only the phase failed", async () => {
  const m = memory([note(1, "session-note/0", "A")], [
    { written: true, outcome: { kind: "ok" } },
    { written: false, outcome: { kind: "unavailable" } },
  ]);
  await mount(m.port, true);
  await press(t.actionOf(t.edit, 1));
  await type("B");
  await press(t.phases.final);
  await save();
  expect(document.querySelector("textarea")!.value).toBe("B");
  await type("A");
  await save();
  const phase = { eventId: "session-phase/0", text: "Završna", supersedes: null };
  expect(m.sent).toEqual([
    { eventId: "session-note/0", text: "B", supersedes: "n1" }, phase,
    { eventId: "session-note/0", text: "A", supersedes: "n2" }, phase,
  ]);
  expect(m.rows.map(r => [r.text, r.supersedes])).toEqual([["A", null], ["B", "n1"], ["A", "n2"], ["Završna", null]]);
  expect(document.querySelector("textarea")).toBeNull();
});

it("corrects a phase whose acknowledgement was lost even when the student restores the original choice", async () => {
  const m = memory([note(1, "session-phase/0", "Nacrt")], [{ written: true, outcome: { kind: "unavailable" } }]);
  await mount(m.port, true);
  await press(t.actionOf(t.edit, 1));
  await press(t.phases.final);
  await save();
  await press(t.phases.draft);
  await type("A");
  await save();
  expect(m.sent).toEqual([
    { eventId: "session-phase/0", text: "Završna", supersedes: "n1" },
    { eventId: "session-note/0", text: "A", supersedes: null },
    { eventId: "session-phase/0", text: "Nacrt", supersedes: "n2" },
  ]);
  expect(m.rows.map(r => r.text)).toEqual(["Nacrt", "Završna", "A", "Nacrt"]);
  expect(document.querySelector("textarea")).toBeNull();
});

it("preserves the draft when the lost response is followed by a foreign successor", async () => {
  const m = memory([], [{ written: true, outcome: { kind: "unavailable" } }]);
  await mount(m.port, true);
  await press(t.actionOf(t.add, 1));
  await press(t.phases.final);
  await save();
  m.rows.push(note(2, "session-phase/0", "Nacrt", "n1"));
  await type("A");
  await save();
  expect(m.sent).toHaveLength(1);
  expect(document.querySelector("[role=alert]")!.textContent).toBe(t.failed.changed);
  expect(document.querySelector("textarea")!.value).toBe("A");
});

it.each(["withdrawal", "return"])("blocks another save after a conflict until a confirmed %s", async mode => {
  const m = memory([], [{ written: false, outcome: { kind: "changed" } }]);
  const sent = { kind: "submission", submissionId: "s", revision: 1, attempt: 1, at: "2026-03-01T10:00:00Z" } as const;
  const withdrawal = { ...sent, kind: "withdrawal" } as const;
  let release!: () => void;
  const pending = new Promise<null>(resolve => { release = () => resolve(null); });
  let n = 0;
  const read: StudentHistory = async () => [[], pending, [sent], mode === "withdrawal" ? [sent, withdrawal] : [sent]][n++] ?? null;
  const current = () => true;
  const due = async () => {
    if (mode === "withdrawal") return { kind: "ready" as const, returned: null };
    if (n === 3) return { kind: "unavailable" as const };
    return { kind: "ready" as const, returned: { returnedAt: "2026-03-02T10:00:00Z", round: 1, revisionDueAt: null } };
  };
  function Host() {
    const [refresh, setRefresh] = useState(0);
    const { access } = useStudentSubmissions(read, "ogledni-rad", true, current, refresh, due);
    return h(SessionNotes, {
      documentId: "ogledni-rad", sessions, own: access === "open", closed: access === "closed",
      checking: access === "checking", unavailable: access === "unavailable", port: m.port,
      onConflict: () => setRefresh(n => n + 1), children: h(SessionNote, { session: 1 }),
    });
  }
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => root!.render(h(Host)));
  await press(t.actionOf(t.add, 1));
  await type("Sačuvaj nacrt.");
  await save();
  for (const message of [t.checking, t.unavailableHistory, mode === "withdrawal" ? t.locked : t.unavailableHistory]) {
    expect(document.body.textContent).toContain(message);
    expect(button(t.save).getAttribute("aria-disabled")).toBe("true");
    await save();
    expect(m.sent).toHaveLength(1);
    expect(document.querySelector("textarea")!.value).toBe("Sačuvaj nacrt.");
    if (message === t.checking) await act(async () => release());
    else await press(t.verify);
  }
  await save();
  expect(m.sent).toHaveLength(2);
  expect(m.rows.map(r => r.text)).toEqual(["Sačuvaj nacrt."]);
});

it("invalidates a held send if the verified ranges change", async () => {
  const m = memory();
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  let held = false;
  const port: SessionNotesPort = {
    list: m.port.list,
    send: async (id, input, current) => {
      held = true;
      await pending;
      if (!current?.()) return { kind: "unavailable" };
      return m.port.send(id, input);
    },
  };
  root = createRoot(document.body.appendChild(document.createElement("div")));
  const render = (split: boolean) => act(async () => root!.render(h(VerifiedPhaseActivity.Provider, {
    value: split ? { total: 10, sessions: [
      { ...sessions[0]!, activeMinutes: 8, parts: [{ firstIndex: 0, lastIndex: 0, activeMinutes: 3 }, { firstIndex: 1, lastIndex: 1, activeMinutes: 5 }] },
      { ...sessions[1]!, activeMinutes: 2 },
    ] } : null,
  }, h(SessionNotes, { documentId: "ogledni-rad", sessions, own: true, port, children: h(SessionNote, { session: 1 }) }))));
  await render(false);
  await press(t.actionOf(t.add, 1));
  await press(t.phases.final);
  await save();
  expect(held).toBe(true);
  await render(true);
  await act(async () => release());
  expect(m.sent).toEqual([]);
  expect(document.querySelector("textarea")).not.toBeNull();
});
