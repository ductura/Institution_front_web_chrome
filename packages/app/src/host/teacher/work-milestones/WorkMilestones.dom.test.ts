// @vitest-environment jsdom
// FUN-PLANER-WEB-RAD: the milestones section over a stand-in client. Invented works and milestones only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { onWorkMilestonesChanged } from "../../../../../../src/client/work-milestones-changed";
import { WorkMilestones } from "./WorkMilestones";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ID1 = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const ID2 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number) => ({ ok: false, status, code: "x" });
type Input = { params?: { documentId: string; milestoneId?: string }; body?: { dueAt?: string } };

/** A stand-in server: each work keeps its own deadline per milestone, as the real route does. */
function server(over: Record<string, (input: Input) => unknown> = {}) {
  const due: Record<string, string | null> = { "w1": "2026-12-10T22:59:00.000Z", "w2": "2026-12-10T22:59:00.000Z" };
  const table: Record<string, (input: Input) => unknown> = {
    "teacher.work.get": ({ params }) => ok({ documentId: params!.documentId, assignmentId: "a1" }),
    // PROC-KT-WEB: no versions from a file in these works.
    "work.milestone-versions.get": () => ok({ versions: [] }),
    "work.milestones.get": ({ params }) => ok({ milestones: [
      { id: ID1, title: "Nacrt rada", description: "Prva cjelovita verzija.", dueAt: due[params!.documentId], state: "open" },
      { id: ID2, title: "Literatura", description: "", dueAt: null, state: "open" },
    ] }),
    "work.milestones.patch": ({ params, body }) => {
      due[params!.documentId] = body!.dueAt!;
      return ok({ id: params!.milestoneId, title: "Nacrt rada", description: "Prva cjelovita verzija.", dueAt: body!.dueAt, state: "open" });
    },
    ...over,
  };
  return vi.fn(async (id: string, input: Input) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
}

describe("WorkMilestones", () => {
  let root: Root | undefined;
  beforeAll(() => {
    // jsdom has no modal dialog; the shared Dialog only needs these two calls.
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call, documentId = "w1") => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(WorkMilestones, { documentId, call })));
    await settle();
    return host;
  };
  const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label)!;
  const typeDate = async (value: string) => {
    const input = document.querySelector<HTMLInputElement>('input[type="text"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
      input.blur();
    });
  };

  it("lists the milestones of the work with title, description and this work's deadline", async () => {
    const host = await mount(server());
    expect(host.querySelector("h2")?.textContent).toBe("Međurokovi");
    expect(host.textContent).toContain("Nacrt rada");
    expect(host.textContent).toContain("Prva cjelovita verzija.");
    expect(host.textContent).toContain("Rok: 10. 12. 2026.");
    expect(host.textContent).toContain("Rok nije određen");
    expect(host.textContent).not.toMatch(/napredak|ritam|po danu|planer/i);
  });

  it("changes the deadline of one work; another work keeps its old deadline", async () => {
    const call = server();
    const host = await mount(call);
    await act(async () => { button("Promijeni rok za ovaj rad").click(); });
    await typeDate("20. 12. 2099.");
    await act(async () => { button("Spremi rok").click(); });
    await settle();
    const patch = call.mock.calls.find((c) => c[0] === "work.milestones.patch")!;
    expect(patch[1]).toMatchObject({ params: { documentId: "w1", milestoneId: ID1 }, body: { dueAt: "2099-12-20T22:59:00.000Z" } });
    expect(host.textContent).toContain("Rok: 20. 12. 2099.");
    expect(document.querySelector("dialog[open]")).toBeNull();
    act(() => root!.unmount());
    document.body.innerHTML = "";
    const other = await mount(call, "w2");
    expect(other.textContent).toContain("Rok: 10. 12. 2026.");
    expect(other.textContent).not.toContain("2099");
  });

  it("a saved deadline tells the other views of this work (mentor card) to read the milestones again", async () => {
    const call = server();
    const changed = vi.fn();
    const off = onWorkMilestonesChanged("w1", changed);
    const otherWork = vi.fn();
    const offOther = onWorkMilestonesChanged("w2", otherWork);
    await mount(call);
    await act(async () => { button("Promijeni rok za ovaj rad").click(); });
    await typeDate("20. 12. 2099.");
    await act(async () => { button("Spremi rok").click(); });
    await settle();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(otherWork).not.toHaveBeenCalled();
    off(); offOther();
  });

  it("409 says the final submission already happened, and the deadline stays as it was", async () => {
    const host = await mount(server({ "work.milestones.patch": () => bad(409) }));
    await act(async () => { button("Promijeni rok za ovaj rad").click(); });
    await typeDate("20. 12. 2099.");
    await act(async () => { button("Spremi rok").click(); });
    await settle();
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Konačna predaja je već bila, pa se rok više ne mijenja.");
    expect(host.textContent).toContain("Rok: 10. 12. 2026.");
  });

  it("422 is its own sentence and the dialog stays open", async () => {
    await mount(server({ "work.milestones.patch": () => bad(422) }));
    await act(async () => { button("Promijeni rok za ovaj rad").click(); });
    await typeDate("20. 12. 2099.");
    await act(async () => { button("Spremi rok").click(); });
    await settle();
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Poslužitelj nije prihvatio taj rok. Odaberite drugi datum.");
    expect(document.querySelector("dialog")).not.toBeNull();
  });

  it("an invalid typed date is not replaced by the old deadline: nothing is sent", async () => {
    const call = server();
    await mount(call);
    await act(async () => { button("Promijeni rok za ovaj rad").click(); });
    await typeDate("31. 2. 2099.");
    await act(async () => { button("Spremi rok").click(); });
    await settle();
    expect(call.mock.calls.some((c) => c[0] === "work.milestones.patch")).toBe(false);
    expect(document.querySelector("dialog")).not.toBeNull();
  });

  it("saving a milestone that has no deadline without choosing a date sends nothing", async () => {
    const call = server();
    await mount(call);
    await act(async () => { document.querySelector<HTMLButtonElement>('button[aria-label="Promijeni rok za ovaj rad: Literatura"]')!.click(); });
    await act(async () => { button("Spremi rok").click(); });
    expect(call.mock.calls.some((c) => c[0] === "work.milestones.patch")).toBe(false);
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Odaberite novi rok.");
  });

  it("a read error is one alert with a retry, not an empty section", async () => {
    let n = 0;
    const call = server({ "work.milestones.get": () => (n++ === 0 ? bad(503) : ok({ milestones: [{ id: ID1, title: "Nacrt rada", description: "", dueAt: null, state: "open" }] })) });
    const host = await mount(call);
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Međurokovi trenutačno nisu dostupni.");
    await act(async () => { button("Pokušaj ponovno").click(); });
    await settle();
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(host.textContent).toContain("Nacrt rada");
  });

  it("a mentoring work (no course assignment, 404) has no section and never reads milestones", async () => {
    const call = server({ "teacher.work.get": () => bad(404) });
    const host = await mount(call);
    expect(host.textContent).toBe("");
    expect(call.mock.calls.some((c) => c[0] === "work.milestones.get")).toBe(false);
  });

  it("no milestones set: nothing is shown", async () => {
    const host = await mount(server({ "work.milestones.get": () => ok({ milestones: [] }) }));
    expect(host.textContent).toBe("");
  });
});
