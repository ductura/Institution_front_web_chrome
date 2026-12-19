// @vitest-environment jsdom
// NF-S-OFFLINE-WEB-2: when the home cannot be read because the browser has no network, the desk offers the works
// this person opened on this device (their links lead into the editor), says that a work never opened here and a
// submission need the network, and reads again by itself once the network returns. A server that fails while online
// keeps the old alert and is not asked in a loop. Invented people and works only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { claimDevice } from "../../../../../../src/client/device-forget.ts";
import { observeSession } from "../../../../../../src/client/session-marks.ts";
import { noteConfirmedPerson, rememberFrame, rememberOpen } from "../../../../../../src/components/editor/offline-open.ts";
import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";

const call = vi.hoisted(() => vi.fn());
const peek = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../src/client/api.ts", async (original) => ({ ...await original<object>(), createApi: () => call }));
vi.mock("../../../../../editor-core/src/journal/atomic-dexie-journal.ts", () => ({ AtomicDexieJournal: { peekDocuments: peek } }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./Guide", () => ({ Guide: () => null }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("../courses/read", () => ({ readHomeExtras: async () => null, serverHistory: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ANA = "a".repeat(64);
const SESSION = { tag: "izmisljena-sesija-ana-01", at: 1_000 };
const ID = "11111111-1111-4111-8111-111111111111";
const TITLE = "Ogledni esej o mjesnim knjižnicama";

let online = true;
function network(value: boolean) {
  online = value;
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => online });
  // Ana opened this work online here earlier: the device is hers, her session is current, the work and its frame are kept.
  claimDevice(ANA, localStorage);
  noteConfirmedPerson(localStorage, ANA);
  observeSession(localStorage, SESSION.tag, SESSION.at);
  rememberOpen(ID, { scope: ANA, documentId: "dokument-izmisljeni-1", session: SESSION }, localStorage);
  rememberFrame(ID, {
    assignments: { courses: [{ id: "kolegij-1", name: "Ogledni kolegij", assignments: [{ id: ID, title: TITLE }] }] },
    work: { assignments: [{ assignmentId: ID, workState: "in_progress" }] },
  }, { store: localStorage, person: () => ANA, jar: null });
  peek.mockImplementation(async (scope: string) => (scope === ANA ? ["dokument-izmisljeni-1"] : []));
  call.mockImplementation(async () => { throw new TypeError("Failed to fetch"); });
});

afterEach(() => {
  online = true;
  localStorage.clear();
  vi.clearAllMocks();
});

async function render() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => { root.render(createElement(HomePage)); });
  return { host, unmount: () => { act(() => root.unmount()); host.remove(); } };
}

it("offline, the desk offers the work opened here, into the editor, and says what needs the network", async () => {
  online = false;
  const { host, unmount } = await render();
  try {
    const desk = host.querySelector("[data-offline-desk]")!;
    expect(desk).not.toBeNull();
    expect(desk.textContent).toContain(TITLE);
    expect(desk.textContent).toContain("Ogledni kolegij");
    const link = desk.querySelector("a")!;
    expect(link.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${ID}`);
    expect(link.getAttribute("aria-label")).toBe(t.offline.continueName(TITLE));
    expect(desk.textContent).toContain(t.offline.noSubmit);
    expect(desk.textContent).toContain(t.offline.notHere);
    // Not the read error of an online page.
    expect(host.textContent).not.toContain(t.errorBody);
    expect(peek.mock.calls).toEqual([[ANA]]);
  } finally {
    unmount();
  }
});

it("offline, another person's mark on the browser offers nothing of Ana's", async () => {
  online = false;
  claimDevice("b".repeat(64), localStorage);
  const { host, unmount } = await render();
  try {
    const desk = host.querySelector("[data-offline-desk]")!;
    expect(desk.textContent).not.toContain(TITLE);
    expect(desk.querySelector("a")).toBeNull();
    expect(peek).not.toHaveBeenCalledWith(ANA);
  } finally {
    unmount();
  }
});

it("the network returns: the home reads again by itself and shows the server's list", async () => {
  online = false;
  const { host, unmount } = await render();
  try {
    expect(host.querySelector("[data-offline-desk]")).not.toBeNull();
    call.mockImplementation(async (route: string) => {
      if (route === "student.assignments.get") return { ok: true, body: { courses: [{ id: "kolegij-1", name: "Ogledni kolegij", assignments: [{ id: ID, title: TITLE, dueAt: "2099-01-01T00:00:00Z" }] }] } };
      if (route === "student.assignment-work.get") return { ok: true, body: { assignments: [{ assignmentId: ID, workState: "in_progress" }] } };
      return { ok: true, body: { assignments: [] } };
    });
    await act(async () => { network(true); });
    expect(host.querySelector("[data-offline-desk]")).toBeNull();
    expect(host.textContent).toContain(TITLE);
  } finally {
    unmount();
  }
});

it("online, a failing server keeps its alert, offers no offline desk and is not asked in a loop", async () => {
  call.mockImplementation(async () => ({ ok: false, status: 503 }));
  const { host, unmount } = await render();
  try {
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.errorBody);
    expect(host.querySelector("[data-offline-desk]")).toBeNull();
    const asked = call.mock.calls.length;
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(call.mock.calls.length).toBe(asked);
    expect(peek).not.toHaveBeenCalled();
  } finally {
    unmount();
  }
});
