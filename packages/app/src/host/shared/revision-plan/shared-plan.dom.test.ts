// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { SharedPlan } from "./SharedPlan";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => (operation: string, input: unknown) => operation === "profile.me.get"
  ? Promise.resolve({ ok: true, body: { sessionTag: "test-session-plan" } }) : api(operation, input) }));

it("requires a reason to return a specific item, preserves it on conflict and waits for a refresh", async () => {
  const item = { id: "i", position: 1, text: "Provjeri izvor.", steps: [{ seq: 1, kind: "response", state: "kept" }] };
  const read = { ok: true, body: { plans: [{ id: "p", revision: 3, items: [item] }] } };
  api.mockResolvedValueOnce(read).mockResolvedValueOnce({ ok: false, status: 409 }).mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValueOnce(read)
    .mockResolvedValueOnce({ ok: true, body: { seq: 2, kind: "decision", state: "returned", text: "Nedostaje godina." } });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(h(SharedPlan, { documentId: "d", role: "teacher" })));
  const click = async (label: string) => act(async () => [...host.querySelectorAll("button")].find(b => b.textContent?.includes(label))!.click());
  expect(api).not.toHaveBeenCalled();
  await click("Zajednički plan");
  const field = host.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Nedostaje godina.");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await click("Vrati na doradu");
  expect(host.querySelector("[role=alert]")?.textContent).toContain("Osvježi");
  expect(field.value).toBe("Nedostaje godina.");
  await click("Vrati na doradu");
  expect(api).toHaveBeenCalledTimes(2);
  await click("Osvježi plan");
  expect(host.querySelector("textarea")?.value).toBe("Nedostaje godina.");
  expect(host.querySelector("textarea")?.disabled).toBe(true);
  await click("Osvježi plan");
  await click("Vrati na doradu");
  expect(api).toHaveBeenLastCalledWith("work.revision-plan-steps.post", {
    params: { documentId: "d", planId: "p", itemId: "i" }, query: undefined,
    body: { kind: "decision", state: "returned", text: "Nedostaje godina.",
      requestKey: expect.stringMatching(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/) as unknown },
  });
  expect(host.querySelector("button[aria-pressed] b")?.textContent).toBe("1");
  expect(host.textContent).toContain("0 od 1 riješeno");
  act(() => root.unmount());
});

it("shows a submitted student's plan without response actions", async () => {
  const item = { id: "i", position: 1, text: "Provjeri izvor.", steps: [] };
  api.mockResolvedValueOnce({ ok: true, body: { plans: [{ id: "p", revision: 3, items: [item] }] } });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(h(SharedPlan, { documentId: "d", role: "student", readOnly: true })));
  await act(async () => host.querySelector("button")!.click());
  expect(host.textContent).toContain("0 od 1 riješeno");
  expect(host.querySelector("details textarea, details button")).toBeNull();
  act(() => root.unmount());
});

it("reloads an open plan on reconnection but never overwrites a draft or polls a closed panel", async () => {
  api.mockReset();
  const item = { id: "i", position: 1, text: "Provjeri izvor.", steps: [] };
  api.mockResolvedValue({ ok: true, body: { plans: [{ id: "p", revision: 3, items: [item] }] } });
  const host = document.createElement("div");
  const root = createRoot(host);
  const reconnect = () => act(async () => { window.dispatchEvent(new Event("online")); });
  await act(async () => root.render(h(SharedPlan, { documentId: "d", role: "student" })));
  await reconnect();
  expect(api).not.toHaveBeenCalled();
  await act(async () => host.querySelector("button")!.click());
  await reconnect();
  expect(api).toHaveBeenCalledTimes(2);
  const field = host.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "Opis izmjene");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await reconnect();
  expect(api).toHaveBeenCalledTimes(2);
  expect(field.value).toBe("Opis izmjene");
  act(() => root.unmount());
});

const comments = vi.hoisted(() => vi.fn());
vi.mock("@/client/comments", () => ({ listComments: comments }));

it("shows only verified comments in the submitted plan and never offers to edit the work", async () => {
  const items = ["linked", "other", "future", "student"].map((threadId, i) => ({
    threadId, id: "item" + i, position: i + 1, nodeId: "a", text: "Provjeri izvor.", steps: [],
  }));
  api.mockReset().mockResolvedValue({ ok: true, body: { plans: [{ id: "p", revision: 3, items }] } });
  comments.mockResolvedValueOnce({ kind: "ok", threads: items.map(({ threadId }) => ({
    id: threadId, revision: threadId === "future" ? 4 : 2,
    anchor: { nodeId: threadId === "other" ? "b" : "a", quote: "izvor" },
    comments: [{ role: threadId === "student" ? "student" : "teacher", body: "Poruka " + threadId }],
  })) });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(h(SharedPlan, { documentId: "d", role: "student", readOnly: true, visitQuote: vi.fn() })));
  expect(comments).not.toHaveBeenCalled();
  await act(async () => host.querySelector("button")!.click());
  expect(comments).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain("Poruka linked");
  expect(host.textContent).not.toMatch(/Poruka (other|future|student)/);
  expect(host.querySelector("details textarea, details button")).toBeNull();
  act(() => root.unmount());
});

it("keeps the most recent exchange visible and preserves the teacher note when expanding past rounds", async () => {
  api.mockReset();
  const item = { id: "history", position: 1, text: "Provjeri izvor.", steps: [
    { seq: 1, kind: "response", state: "kept", text: "Prvo obrazloženje." },
    { seq: 2, kind: "decision", state: "returned", text: "Dodaj godinu." },
    { seq: 3, kind: "response", state: "revised", text: "Dodana je godina." },
  ] };
  api.mockResolvedValueOnce({ ok: true, body: { plans: [{ id: "p", revision: 3, items: [item] }] } });
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(h(SharedPlan, { documentId: "d", role: "teacher" })));
  await act(async () => host.querySelector("button")!.click());
  const record = host.querySelector("details")!;
  const toggle = record.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
  const note = record.querySelector("textarea")!;
  expect(record.textContent).not.toContain("Prvo obrazloženje.");
  expect(record.textContent).toContain("Dodaj godinu.");
  expect(record.textContent).toContain("Dodana je godina.");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(note, "Provjeri stranicu.");
    note.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => toggle.click());
  expect(record.textContent).toContain("Prvo obrazloženje.");
  await act(async () => toggle.click());
  expect(note.value).toBe("Provjeri stranicu.");
  expect(api).toHaveBeenCalledTimes(1);
  act(() => root.unmount());
});

it("reviews in plan order, preserves a skipped reason, and advances focus only after one confirmed write", async () => {
  const items = [2, 1].map(position => ({
    id: "answer-" + position, position, text: "Uputa " + position,
    steps: [{ seq: 1, kind: "response", state: "revised", text: "Odgovor " + position }],
  }));
  const read = { ok: true, body: { plans: [{ id: "guided", revision: 3, items }] } };
  const saved = (state: string, text: string | null) => ({ ok: true, body: { seq: 2, kind: "decision", state, text } });
  let finish!: () => void;
  api.mockReset().mockResolvedValueOnce(read)
    .mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(saved("accepted", null)); }))
    .mockResolvedValueOnce(saved("returned", "Navedi izvor."));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const button = (label: string) => [...host.querySelectorAll("button")].find(b => !b.closest("[hidden]") && b.textContent?.includes(label))!;
  const click = (label: string) => act(async () => button(label).click());
  const focused = () => document.activeElement?.closest("details")?.dataset.position;
  try {
    await act(async () => root.render(h(SharedPlan, { documentId: "guided-work", role: "teacher", submittedRevision: 4 })));
    await click("Zajednički plan");
    await click("Pregledaj odgovore");
    expect(focused()).toBe("1");
    const note = host.querySelector<HTMLTextAreaElement>("details:not([hidden]) textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(note, "Navedi izvor.");
      note.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click("Preskoči");
    expect(focused()).toBe("2");
    expect(button("Preskoči").getAttribute("aria-label")).toContain("stavku 1");
    await act(async () => { const accept = button("Prihvati stavku"); accept.click(); accept.click(); });
    expect(api).toHaveBeenCalledTimes(2);
    expect(button("Preskoči").disabled).toBe(true);
    expect(focused()).toBe("2");
    await act(async () => finish());
    expect(focused()).toBe("1");
    expect(note.value).toBe("Navedi izvor.");
    expect(host.textContent).toContain("Stavka 1 od 2 · Za pregled (1)");
    await click("Vrati na doradu");
    expect(api.mock.calls.slice(1).map(([, request]) => request.params.itemId)).toEqual(["answer-2", "answer-1"]);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Pregled odgovora");
    await click("Sve stavke");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Filtriraj stavke po statusu");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
