// @vitest-environment jsdom
// NF-N-OBRAZ-WEB: the submissions screen with "Objavi pripremljeno" and the state of each work. Invented people only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SubmissionsRead, TeacherSubmissionsPort } from "../../../../../../../src/client/teacher-submissions.ts";
import TeacherSubmissions from "../TeacherSubmissions";
import type { SkupnoPort } from "../skupno/port";
import type { ObjavaOutcome } from "./contract";
import { objavaMessages as t } from "./messages.hr";
import type { ObjavaPort } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000cc";
const NAMES = { [A]: "Šime Novak", [B]: "Ana Kovač" };
const ROWS: SubmissionsRead = { kind: "ready", rows: [
  { studentId: A, documentId: "doc-a", revision: 1, late: false, requestedMinute: "2026-12-15T21:30:00.000Z" },
  { studentId: B, documentId: "doc-b", revision: 1, late: false, requestedMinute: "2026-12-15T22:00:00.000Z" },
] };

describe("Objavi pripremljeno on the submissions screen", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label);
  const box = (name: string) => [...document.querySelectorAll<HTMLInputElement>("input[type=checkbox]")].find((i) => i.closest("label")?.textContent === `Odaberi: ${name}` || i.closest("label")?.textContent?.includes(name));
  async function mount(answer: (ids: readonly string[]) => ObjavaOutcome) {
    const publish = vi.fn(async (_assignmentId: string, ids: readonly string[]) => answer(ids));
    const listPort = { list: async () => ROWS, open: async () => ({ kind: "nepoznato" }) } as unknown as TeacherSubmissionsPort;
    const skupno: SkupnoPort = { send: async () => ({ kind: "nepoznato" }) };
    const objava: ObjavaPort = { publish };
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root!.render(h(TeacherSubmissions, { port: listPort, assignmentId: ASSIGNMENT, names: NAMES, skupno, objava })); });
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
    return { host, publish };
  }

  it("the list says once that the state is unknown until the server confirms a publication, then shows the date", async () => {
    const { host, publish } = await mount((ids) => ({ kind: "odgovor", published: new Map(ids.map((id) => [id, "2026-12-13T10:00:00.000Z"])) }));
    const states = () => [...host.querySelectorAll("[data-testid=objava-state]")].map((e) => e.textContent);
    const note = () => [...host.querySelectorAll("[data-testid=objava-napomena]")].map((e) => e.textContent);
    expect(states()).toEqual([]);
    expect(note()).toEqual([t.stateNote]);
    expect(button(t.publish)!.disabled).toBe(true);
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    expect([...document.querySelectorAll("[data-testid=objava-names] li")].map((l) => l.textContent)).toEqual(["Ana Kovač"]);
    expect(publish).not.toHaveBeenCalled();
    await click(button(t.send));
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(publish).toHaveBeenCalledWith(ASSIGNMENT, ["doc-b"]);
    expect(document.querySelector("[data-testid=objava-summary]")!.textContent).toBe("Objavljen je 1 rad.");
    await click(button(t.close));
    // Rows keep the server's order: Šime Novak first, Ana Kovač (the one published) second.
    const rows = [...host.querySelectorAll("[data-submission-row]")].map((r) => r.querySelector("[data-testid=objava-state]")?.textContent ?? null);
    expect(rows).toEqual([null, expect.stringMatching(/Objavljeno 13\.\s*12\.\s*2026/)]);
    expect(note()).toEqual([t.stateNote]);
  });

  it("an answer that proves nothing keeps the state unknown and says the publication may not have happened", async () => {
    const { host } = await mount(() => ({ kind: "nepoznato" }));
    await click(box("Šime Novak"));
    await click(button(t.publish));
    await click(button(t.send));
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(document.querySelector("[role=alert]")?.textContent).toContain("možda nije provedena");
    expect(host.querySelectorAll("[data-testid=objava-state]")).toHaveLength(0);
    expect(host.querySelector("[data-testid=objava-napomena]")?.textContent).toBe(t.stateNote);
  });
});
