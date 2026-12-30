// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { observeSession, endSessions } from "@/client/session-marks";
import { DraftAccess } from "./DraftAccess";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const session = { tag: "ogled", at: 1 };
const entry = { id: "00000000-0000-4000-8000-000000000001", at: "2026-11-10T13:10:00.000Z",
  surface: "live_view", role: "teacher", reader: { givenName: "Ogledna", familyName: "Nastavnica" } };
function page(entries = [entry], continued = false) {
  return Response.json({ entries, continued, next: null });
}
const request = vi.fn<typeof fetch>();
let root: Root;
const host = document.createElement("div");
function mount(documentId = "izmisljeni-rad", href = "/dnevnik") {
  act(() => root.render(h(DraftAccess, { documentId, href, session })));
}
const click = async () => act(async () => host.querySelector("button")!.click());
const time = () => host.querySelector("time")?.textContent;
beforeEach(() => {
  vi.stubGlobal("fetch", request);
  observeSession(localStorage, session.tag, session.at);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  request.mockReset();
  localStorage.clear();
});

it.each(["teacher", "mentor", "seminar_teacher"])("reads this draft only on demand and shows just the newest eligible window for %s", async role => {
  request.mockResolvedValueOnce(page([
    { ...entry, id: entry.id.replace(/1$/, "2"), at: "2026-11-10T15:10:00.000Z", surface: "replay" },
    { ...entry, id: entry.id.replace(/1$/, "3"), at: "2026-11-10T14:10:00.000Z", role: "unknown" },
    { ...entry, id: entry.id.replace(/1$/, "4"), at: "2026-11-10T12:10:00.000Z" },
    { ...entry, role },
  ]));
  mount();
  expect(request).not.toHaveBeenCalled();
  await click();
  expect(request).toHaveBeenCalledTimes(1);
  expect(String(request.mock.calls[0]![0])).toMatch(/\/student\/works\/izmisljeni-rad\/access-log$/);
  expect(time()).toBe("14:10–14:15");
  expect(host.textContent).not.toContain("Ogledna");
  expect(host.textContent).toContain("ni čita li ga netko sada");
  expect(host.querySelector("a")?.getAttribute("href")).toBe("/dnevnik");
  await click();
  expect(time()).toBeUndefined();
});

it("limits a missing entry to this page", async () => {
  request.mockResolvedValueOnce(page([{ ...entry, surface: "submitted_text" }]));
  mount();
  await click();
  expect(host.textContent).toContain("Na prvoj stranici");
  expect(time()).toBeUndefined();
});

it.each(["cancel", "hide", "logout", "another work", "another assignment", "account"])("discards a late response after %s", async action => {
  let finish!: (response: Response) => void;
  request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  mount();
  await click();
  if (action === "another work") mount("drugi-rad");
  if (action === "another assignment") mount(undefined, "/drugi");
  if (action === "cancel") await click();
  if (action === "hide") act(() => { window.dispatchEvent(new Event("pagehide")); });
  if (action === "logout") act(() => { endSessions(localStorage, [session.tag]); window.dispatchEvent(new Event("storage")); });
  if (action === "account") observeSession(localStorage, "druga", 2);
  if (action !== "account") expect(request.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  await act(async () => finish(page()));
  expect(time()).toBeUndefined();
  expect(host.querySelector("a")).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it.each(["storage", "pagehide"])("clears the visible result synchronously on %s", async event => {
  request.mockResolvedValueOnce(page());
  mount();
  await click();
  expect(time()).toBeTruthy();
  act(() => {
    if (event === "storage") endSessions(localStorage, [session.tag]);
    window.dispatchEvent(new Event(event));
    expect(time()).toBeUndefined();
  });
});

it.each([401, 403, 404, 503])("does not keep a previous result on a fresh read returning %i", async status => {
  request.mockResolvedValueOnce(page()).mockResolvedValueOnce(Response.json({ code: "unavailable" }, { status }));
  mount();
  await click();
  expect(time()).toBeTruthy();
  await click();
  await click();
  expect(time()).toBeUndefined();
  expect(host.querySelector("a")).toBeNull();
});

it("returns to the closed state on a new session timestamp and ignores the earlier request", async () => {
  let finish!: (response: Response) => void;
  request.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce(page());
  mount();
  await click();
  expect(host.textContent).toContain("Učitavam");
  observeSession(localStorage, session.tag, 2);
  act(() => root.render(h(DraftAccess, {
    documentId: "izmisljeni-rad", href: "/dnevnik", session: { ...session, at: 2 },
  })));
  expect(request.mock.calls[0]![1]?.signal?.aborted).toBe(true);
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
  expect(host.textContent).not.toContain("Učitavam");
  expect(request).toHaveBeenCalledTimes(1);
  await click();
  expect(time()).toBe("14:10–14:15");
  await act(async () => finish(page([])));
  expect(time()).toBe("14:10–14:15");
  expect(request).toHaveBeenCalledTimes(2);
});
