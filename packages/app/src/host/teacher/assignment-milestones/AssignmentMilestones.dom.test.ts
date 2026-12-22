// @vitest-environment jsdom
// The teacher's milestones on the edit page: read, add, edit, move, remove, save the whole list, and the states
// loading, empty, error with retry, signed out, 409 and 422. Every name and text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import AssignmentMilestones from "./AssignmentMilestones";
import { assignmentMilestonesMessages as t } from "./messages.hr";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const A = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const M1 = "7f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e51";
const M2 = "7f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e52";
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const bad = (status: number, code = "x") => ({ ok: false, status, code });
const one = { id: M1, title: "Nacrt", description: "Prvi dio", dueAt: "2099-11-10T09:30:00.000Z" };
const two = { id: M2, title: "Konačna verzija", description: "", dueAt: "2099-12-01T09:30:00.000Z" };

describe("AssignmentMilestones", () => {
  let root: Root | undefined;
  beforeAll(() => {
    // jsdom has no modal dialog; the shared Dialog only needs these two calls.
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  async function mount(answer: (id: string, input: { body?: unknown }) => unknown) {
    const client = vi.fn(async (id: string, input: { body?: unknown }) => answer(id, input));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentMilestones, {
        assignmentId: A, opensAt: "2099-10-01T08:00:00.000Z", dueAt: "2099-12-20T22:59:00.000Z", client: client as unknown as Call,
      })));
    });
    return { host, client };
  }
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === label)!;
  const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); };
  const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    await act(async () => {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const field = (label: string) => document.querySelector<HTMLInputElement>(`[id]`) && [...document.querySelectorAll("label")].find((l) => l.textContent === label)
    ? document.getElementById([...document.querySelectorAll("label")].find((l) => l.textContent === label)!.htmlFor) as HTMLInputElement : null;
  const titles = () => [...document.querySelectorAll("li[data-milestone] summary strong")].map((c) => c.textContent);
  const putBodies = (client: ReturnType<typeof vi.fn>) => client.mock.calls.filter((c) => c[0] === "teacher.assignment-milestones.put").map((c) => (c[1] as { body: unknown }).body);

  it("shows the list with the sentence for who sees it", async () => {
    const { host } = await mount(() => ok({ milestones: [one, two] }));
    expect(host.textContent).toContain(t.explain);
    expect(titles()).toEqual(["Nacrt", "Konačna verzija"]);
    expect(host.textContent).toContain("10. 11. 2099.");
  });

  it("shows the assignment span and restores the saved order without a write on discard", async () => {
    const { host, client } = await mount(() => ok({ milestones: [one, two] }));
    expect([...host.querySelectorAll("dd")].map((cell) => cell.textContent)).toEqual(["1. 10. 2099.", "20. 12. 2099."]);
    expect(host.querySelector("details[open]")).toBeNull();
    await click(host.querySelector("summary")!);
    expect(host.querySelector("details[open]")?.textContent).toContain(one.description);
    await click(button(t.remove(one.title)));
    expect(titles()).toEqual([two.title]);
    await click(button(t.discard));
    expect(titles()).toEqual([one.title, two.title]);
    expect(button(t.save)).toBeUndefined();
    expect(putBodies(client)).toEqual([]);
  });

  it("says so when the assignment has no milestones", async () => {
    const { host } = await mount(() => ok({ milestones: [] }));
    expect(host.textContent).toContain(t.empty);
  });

  it("a mentoring assignment (404) renders nothing", async () => {
    const { host } = await mount(() => bad(404));
    expect(host.textContent).toBe("");
  });

  it("an error is not an empty list: it offers a retry that reads again", async () => {
    let n = 0;
    const { host, client } = await mount(() => (n++ === 0 ? bad(503) : ok({ milestones: [one] })));
    expect(host.textContent).toContain(t.unavailable);
    expect(host.textContent).not.toContain(t.empty);
    await click(button(t.retry));
    expect(client).toHaveBeenCalledTimes(2);
    expect(titles()).toEqual(["Nacrt"]);
  });

  it("an expired session says so", async () => {
    const { host } = await mount(() => bad(401));
    expect(host.textContent).toContain(t.signedOut);
  });

  it("adds a milestone, saves the whole list and shows the saved list", async () => {
    const { host, client } = await mount((id, input) => (id.endsWith(".get") ? ok({ milestones: [one] })
      : ok({ milestones: [one, { id: M2, ...(input.body as { milestones: object[] }).milestones[1] }] })));
    await click(button(t.add));
    await type(field(t.titleLabel)!, "Konačna verzija");
    const day = field(t.dateLabel)!;
    await type(day, "1. 12. 2099.");
    await act(async () => { day.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    await click(button(t.apply));
    expect(titles()).toEqual(["Nacrt", "Konačna verzija"]);
    expect(host.textContent).toContain(t.unsaved);
    await click(button(t.save));
    const [body] = putBodies(client) as { milestones: { id?: string; title: string }[] }[];
    expect(body!.milestones.map((m) => m.title)).toEqual(["Nacrt", "Konačna verzija"]);
    expect(body!.milestones[0]!.id).toBe(M1);
    expect(body!.milestones[1]).not.toHaveProperty("id");
    expect(host.textContent).toContain(t.saved);
    expect(host.textContent).not.toContain(t.unsaved);
  });

  it("edits a title and sends it with the same id", async () => {
    const { client } = await mount((id) => (id.endsWith(".get") ? ok({ milestones: [one] }) : ok({ milestones: [{ ...one, title: "Novi naslov" }] })));
    await click(button(t.edit("Nacrt")));
    await type(field(t.titleLabel)!, "Novi naslov");
    await click(button(t.apply));
    await click(button(t.save));
    expect(putBodies(client)).toEqual([{ milestones: [{ id: M1, title: "Novi naslov", description: "Prvi dio", dueAt: one.dueAt }] }]);
  });

  it("moves down and up, and removes", async () => {
    await mount(() => ok({ milestones: [one, two] }));
    await click(button(t.down("Nacrt")));
    expect(titles()).toEqual(["Konačna verzija", "Nacrt"]);
    expect(button(t.up("Konačna verzija")).disabled).toBe(true);
    await click(button(t.up("Nacrt")));
    expect(titles()).toEqual(["Nacrt", "Konačna verzija"]);
    await click(button(t.remove("Nacrt")));
    expect(titles()).toEqual(["Konačna verzija"]);
  });

  it("a new line without a title is refused in the dialog and nothing is added", async () => {
    await mount(() => ok({ milestones: [] }));
    await click(button(t.add));
    await click(button(t.apply));
    expect(document.body.textContent).toContain(t.lineErrors.noTitle);
    expect(titles()).toEqual([]);
  });

  it("the save button is off while nothing changed, and a list that breaks the rules is not sent", async () => {
    const { client } = await mount(() => ok({ milestones: [one, two] }));
    expect(button(t.save)).toBeUndefined();
    await click(button(t.down("Nacrt")));
    await click(button(t.save));
    expect(putBodies(client)).toEqual([]);
    expect(document.body.textContent).toContain(t.listProblem);
    expect(document.body.textContent).toContain(t.lineErrors.backwards);
  });

  it("a 409 says a stage was already submitted and reads the list again, so the line is back", async () => {
    let gets = 0;
    const { host } = await mount((id) => (id.endsWith(".get") ? (gets++, ok({ milestones: [one, two] })) : bad(409, "conflict")));
    await click(button(t.remove("Konačna verzija")));
    expect(titles()).toEqual(["Nacrt"]);
    await click(button(t.save));
    expect(gets).toBe(2);
    expect(titles()).toEqual(["Nacrt", "Konačna verzija"]);
    expect(host.textContent).toContain(t.conflict);
  });

  it("a 422 shows the reason and keeps the edits", async () => {
    const { host } = await mount((id) => (id.endsWith(".get") ? ok({ milestones: [one, two] }) : bad(422, "invalid_input")));
    await click(button(t.remove("Nacrt")));
    await click(button(t.save));
    expect(host.textContent).toContain(t.invalid("invalid_input"));
    expect(titles()).toEqual(["Konačna verzija"]);
  });

  it("a save without a sure answer keeps the edits and does not claim it was not saved", async () => {
    const { host } = await mount((id) => (id.endsWith(".get") ? ok({ milestones: [one] }) : bad(503)));
    await click(button(t.remove("Nacrt")));
    await click(button(t.save));
    expect(host.textContent).toContain(t.unconfirmed);
    expect(host.textContent).not.toContain(t.failed);
    expect(host.textContent).not.toContain(t.saved);
  });
});
