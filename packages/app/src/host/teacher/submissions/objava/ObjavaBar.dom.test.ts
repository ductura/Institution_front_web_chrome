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
import { objavaPort, type ObjavaPort, type ObjavaTransport } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b1";
const ASSIGNMENT = "00000000-0000-4000-8000-0000000000cc";
const SUBMISSION: Record<string, string> = { "doc-a": "00000000-0000-4000-8000-0000000000a5", "doc-b": "00000000-0000-4000-8000-0000000000b5" };
const NEWER = "00000000-0000-4000-8000-0000000000b6";
type Targets = Awaited<ReturnType<ObjavaPort["targets"]>>;
const current = (ids: readonly string[]): Targets => new Map(ids.map((documentId) => [documentId, { documentId, submissionId: SUBMISSION[documentId]!, revision: 1 }]));
const withNewer: Targets = new Map([["doc-b", { documentId: "doc-b", submissionId: NEWER, revision: 2 }]]);
const sameRevision: Targets = new Map([["doc-b", { documentId: "doc-b", submissionId: NEWER, revision: 1 }]]);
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
  const mount = (answer: (ids: readonly string[]) => ObjavaOutcome) =>
    mountPort(vi.fn(async (_assignmentId: string, ids: readonly string[], _expected: readonly (string | null)[]) => answer(ids)));
  async function mountPort<P extends ObjavaPort["publish"]>(publish: P) {
    const targets = vi.fn(async (_assignmentId: string, ids: string[]) => current(ids));
    const list = vi.fn(async () => ROWS);
    const listPort = { list, open: async () => ({ kind: "nepoznato" }) } as unknown as TeacherSubmissionsPort;
    const skupno: SkupnoPort = { send: async () => ({ kind: "nepoznato" }) };
    const objava: ObjavaPort = { publish, targets };
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root!.render(h(TeacherSubmissions, { port: listPort, assignmentId: ASSIGNMENT, names: NAMES, skupno, objava, workHref: (id: string) => `/rad/${id}` })); });
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
    return { host, publish, targets, list };
  }

  it("the list says once that the state is unknown until the server confirms a publication, then shows the date", async () => {
    const { host, publish } = await mount((ids) => ({ kind: "odgovor", published: new Map(ids.map((id) => [id, "2026-12-13T10:00:00.000Z"])) }));
    const states = () => [...host.querySelectorAll("[data-testid=objava-state]")].map((e) => e.textContent);
    const note = () => [...host.querySelectorAll("[data-testid=objava-napomena]")].map((e) => e.textContent);
    expect(states()).toEqual([]);
    // The note stands beside publishing: it shows once somebody is chosen.
    expect(note()).toEqual([]);
    expect(button(t.publish)).toBeUndefined();
    await click(box("Ana Kovač"));
    expect(note()).toEqual([t.stateNote]);
    await click(button(t.publish));
    expect([...document.querySelectorAll("[data-testid=objava-names] li")].map((l) => l.textContent)).toEqual(["Ana Kovač"]);
    expect(publish).not.toHaveBeenCalled();
    await click(button(t.send));
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(publish).toHaveBeenCalledWith(ASSIGNMENT, ["doc-b"], [SUBMISSION["doc-b"]]);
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

  it("trying again in the open dialog after a lost answer shows the publication, though the rubric changed between", async () => {
    let version = 2;
    const bodies: { rubricVersion: number; requestKey: string }[] = [];
    const call = (async (id: string, input: { body?: unknown }) => {
      if (id === "teacher.assignment-rubric.get") return { ok: true, status: 200, body: { version, criteria: [] } };
      const body = input.body as (typeof bodies)[number];
      bodies.push(body);
      if (bodies.length === 1) { version = 3; throw new TypeError("connection lost"); }
      if (JSON.stringify(body) !== JSON.stringify(bodies[0])) return { ok: false, status: 409, code: "conflict" };
      return { ok: true, status: 200, body: { publications: [{ documentId: "doc-b", created: false, publication: { publishedAt: "2026-12-13T10:00:00.000Z" } }] } };
    }) as unknown as ObjavaTransport;
    await mountPort(objavaPort(call).publish);
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    await click(button(t.send));
    await vi.waitFor(() => expect(document.querySelector("[role=alert]")?.textContent).toContain("možda nije provedena"));
    await click(button(t.send));
    await vi.waitFor(() => expect(document.querySelector("[data-testid=objava-summary]")?.textContent).toBe("Objavljen je 1 rad."));
    expect(bodies).toHaveLength(2);
  });

  it("a submission newer than the list is named before anything is sent; the selection survives the fresh list", async () => {
    const { publish, targets, list } = await mount(() => ({ kind: "nepoznato" }));
    targets.mockResolvedValueOnce(withNewer);
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    expect(button(t.send)!.disabled).toBe(true);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(t.newSubmission);
    const link = document.querySelector("[data-testid=objava-changed] a")!;
    expect([link.textContent, link.getAttribute("href")]).toEqual([t.openWork("Ana Kovač"), "/rad/doc-b"]);
    await click(document.querySelector("dialog")!.querySelector("[data-testid=objava-changed] ~ button"));
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(list).toHaveBeenCalledTimes(2);
    expect(box("Ana Kovač")!.checked).toBe(true);
    expect(publish).not.toHaveBeenCalled();
  });

  it("a refused publication reads the submissions again, says whose changed and never resends by itself", async () => {
    const { publish, targets } = await mount(() => ({ kind: "greska", code: "conflict" }));
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    targets.mockResolvedValueOnce(withNewer);
    await click(button(t.send));
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(document.querySelector("[role=alert]")?.textContent).toContain(t.newSubmission);
    expect(document.querySelector("[data-testid=objava-changed]")?.textContent).toBe(t.openWork("Ana Kovač"));
    expect(button(t.send)!.disabled).toBe(true);
    expect(box("Ana Kovač")!.checked).toBe(true);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("another submission under the same revision is named, stays named after reopening and clears with a fresh list", async () => {
    const { publish, targets } = await mount(() => ({ kind: "greska", code: "conflict" }));
    const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
    const named = () => document.querySelector("[data-testid=objava-changed]")?.textContent;
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    targets.mockResolvedValue(sameRevision);
    await click(button(t.send));
    await settle();
    expect(document.querySelector("[role=alert]")?.textContent).toContain(t.newSubmission);
    expect(named()).toBe(t.openWork("Ana Kovač"));
    expect(button(t.send)!.disabled).toBe(true);
    await click(button(t.cancel));
    await click(button(t.publish));
    await settle();
    expect(named()).toBe(t.openWork("Ana Kovač"));
    expect(button(t.send)!.disabled).toBe(true);
    expect(publish).toHaveBeenCalledTimes(1);
    await click(document.querySelector("[data-testid=objava-changed] ~ button"));
    await settle();
    await click(button(t.publish));
    await settle();
    expect(named()).toBeUndefined();
    expect(button(t.send)!.disabled).toBe(false);
  });

  it("changed criteria also refuse: the text covers both causes and the send waits for a fresh list", async () => {
    const { publish } = await mount(() => ({ kind: "greska", code: "conflict" }));
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    await click(button(t.send));
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    expect(document.querySelector("[role=alert]")?.textContent).toContain(t.failed.conflict);
    expect(document.querySelector("[data-testid=objava-changed]")).toBeNull();
    expect(button(t.send)!.disabled).toBe(true);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it.each([["in the same dialog", false], ["after closing and opening the dialog", true]])("a refusal after a lost answer never says that nothing was published: %s", async (_name, reopen) => {
    const answers: ObjavaOutcome[] = [{ kind: "nepoznato" }, { kind: "greska", code: "conflict" }];
    const { publish } = await mount(() => answers.shift()!);
    const settle = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); }); };
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    await click(button(t.send));
    await settle();
    if (reopen) { await click(button(t.cancel)); await click(button(t.publish)); await settle(); }
    await click(button(t.send));
    await settle();
    const alert = document.querySelector("[role=alert]")?.textContent;
    expect(alert).toContain(t.conflictUnsure);
    expect(alert).not.toContain("Ništa nije objavljeno");
    expect(document.querySelector("[data-testid=objava-changed]")).toBeNull();
    expect(button(t.send)!.disabled).toBe(true);
    expect(box("Ana Kovač")!.checked).toBe(true);
    expect(publish).toHaveBeenCalledTimes(2);
  });

  it("a confirmed publication ends the uncertainty: a later refusal says that nothing was published", async () => {
    const answers: ObjavaOutcome[] = [
      { kind: "nepoznato" }, { kind: "odgovor", published: new Map([["doc-b", "2026-12-13T10:00:00.000Z"]]) }, { kind: "greska", code: "conflict" },
    ];
    await mount(() => answers.shift()!);
    const settle = async () => { for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); }); };
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    await click(button(t.send));
    await settle();
    await click(button(t.send));
    await settle();
    await click(button(t.close));
    if (!box("Ana Kovač")!.checked) await click(box("Ana Kovač"));
    await click(button(t.publish));
    await settle();
    await click(button(t.send));
    await settle();
    expect(document.querySelector("[role=alert]")?.textContent).toContain(t.failed.conflict);
  });

  it("a fresh list between two refusals does not end the uncertainty: the list carries no publication state", async () => {
    const answers: ObjavaOutcome[] = [{ kind: "nepoznato" }, { kind: "greska", code: "conflict" }, { kind: "greska", code: "conflict" }];
    const { publish, list } = await mount(() => answers.shift()!);
    const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
    const send = async () => { await click(button(t.send)); await settle(); };
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    await send();
    await send();
    await click(button(t.refreshList));
    await settle();
    expect(list).toHaveBeenCalledTimes(2);
    await click(button(t.publish));
    await settle();
    await send();
    expect(publish).toHaveBeenCalledTimes(3);
    const alert = document.querySelector("[role=alert]")?.textContent;
    expect(alert).toContain(t.conflictUnsure);
    expect(alert).not.toContain("Ništa nije objavljeno");
  });

  it("a confirmed answer ends the uncertainty only for the works it was sent for", async () => {
    const answers: ObjavaOutcome[] = [
      { kind: "nepoznato" }, { kind: "odgovor", published: new Map([["doc-b", "2026-12-13T10:00:00.000Z"]]) }, { kind: "greska", code: "conflict" },
    ];
    const { publish } = await mount(() => answers.shift()!);
    const settle = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); }); };
    const pick = async (...names: string[]) => {
      for (const name of Object.values(NAMES)) if (box(name)!.checked !== names.includes(name)) await click(box(name));
      await click(button(t.publish));
      await settle();
      await click(button(t.send));
      await settle();
    };
    await pick("Šime Novak", "Ana Kovač");
    await click(button(t.cancel));
    await pick("Ana Kovač");
    await click(button(t.close));
    await pick("Šime Novak");
    expect(publish.mock.calls.map(([, ids]) => [...ids].sort())).toEqual([["doc-a", "doc-b"], ["doc-b"], ["doc-a"]]);
    expect(document.querySelector("[role=alert]")?.textContent).toContain(t.conflictUnsure);
  });

  it("unconfirmed submissions block the send until they are read again", async () => {
    const { publish, targets } = await mount((ids) => ({ kind: "odgovor", published: new Map(ids.map((id) => [id, "2026-12-13T10:00:00.000Z"])) }));
    targets.mockResolvedValueOnce(null);
    await click(box("Ana Kovač"));
    await click(button(t.publish));
    expect(button(t.send)!.disabled).toBe(true);
    await click(button(t.retry));
    expect(button(t.send)!.disabled).toBe(false);
    await click(button(t.send));
    expect(publish).toHaveBeenCalledWith(ASSIGNMENT, ["doc-b"], [SUBMISSION["doc-b"]]);
  });
});
