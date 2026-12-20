// @vitest-environment jsdom
// NF-S-OFFLINE-WEB-2: a host started without a network opens only the student's desk and a work's editor, only for
// the browser's last signed-in person whose recorded session is current, and keeps that page when the network
// returns; anyone else, any other route and an online failure keep the host's screen. Invented people only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionRead } from "../../../../../../src/client/api.ts";
import { claimDevice, forgetPersonOnDevice } from "../../../../../../src/client/device-forget.ts";
import { notePagePerson } from "../../../../../../src/client/page-person.ts";
import { endAfterLogout, observeSession } from "../../../../../../src/client/session-marks.ts";
import { PERSON_KEY, noteConfirmedPerson } from "../../../../../../src/components/editor/offline-open.ts";
import { OfflineStudentHost, offlineStudentRoute, useOfflineStudentRoute, type OfflineRoute } from "./offline-host";

const readSession = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../src/client/api.ts", async (original) => ({ ...await original<object>(), readSession }));
// The two pages the frame mounts itself: stand-ins that show what the host gives them.
vi.mock("./HomePage", async () => {
  const { useHost } = await import("../../context");
  const { createElement: h } = await import("react");
  return { HomePage: () => { const v = useHost(); return h("p", { "data-probe": "" }, `STOL|${v.role}|${String(v.displayName)}|${String(v.institution)}|${v.page.path}`); } };
});
vi.mock("../WorkEditorPage", async () => {
  const { useHost } = await import("../../context");
  const { createElement: h } = await import("react");
  return { WorkEditorPage: ({ assignmentId }: { assignmentId: string }) => { const v = useHost(); return h("p", { "data-probe": "" }, `UREDNIK|${assignmentId}|${v.role}|${String(v.displayName)}|${v.page.path}`); } };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ANA = "a".repeat(64);
const SESSION = { tag: "izmisljena-sesija-ana-01", at: 1_000 };
const WORK = "/student/radni-prostor/11111111-1111-4111-8111-111111111111";
const UNAVAILABLE: SessionRead = { kind: "unavailable" };

let online = false;
function network(value: boolean) {
  online = value;
  window.dispatchEvent(new Event(value ? "online" : "offline"));
}

beforeEach(() => {
  localStorage.clear();
  online = false;
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => online });
  claimDevice(ANA, localStorage);
  noteConfirmedPerson(localStorage, ANA);
  observeSession(localStorage, SESSION.tag, SESSION.at);
  readSession.mockReset();
  readSession.mockImplementation(async () => UNAVAILABLE);
});

afterEach(() => {
  localStorage.clear();
  notePagePerson(null);
});

describe("offlineStudentRoute", () => {
  it("only the desk (also under a faculty) and a work's editor, never its submission or another page", () => {
    expect(offlineStudentRoute("/student/moji-zadaci")).toMatchObject({ workspace: false });
    expect(offlineStudentRoute("/fakultet/ogledni-fakultet/student/moji-zadaci")).toMatchObject({ workspace: false });
    expect(offlineStudentRoute(WORK)).toMatchObject({ workspace: true });
    for (const route of [`${WORK}/predaja`, `${WORK}/predaja/slanje`, "/", "/student/moji-kolegiji", "/nastavnik/moji-kolegiji", "/student/moji-zadaci/arhiva"]) {
      expect(offlineStudentRoute(route), route).toBeNull();
    }
  });
});

/** The hook inside a stand-in for the shell: it renders what the shell would choose. */
function harness(route: string, initial: SessionRead | null) {
  const host = document.createElement("div");
  const root = createRoot(host);
  const seen: (OfflineRoute | null)[] = [];
  let setSession: (next: SessionRead) => void = () => {};
  function Shell({ session }: { session: SessionRead | null }) {
    const offline = useOfflineStudentRoute(session, route, setSession);
    seen.push(offline);
    return createElement("p", null, offline === null ? "ZASLON-SESIJE" : offline.workspace ? "UREDNIK" : "STOL");
  }
  const render = (session: SessionRead | null) => act(async () => { root.render(createElement(Shell, { session })); });
  setSession = (next) => { void render(next); };
  return { host, render, seen, unmount: () => act(() => root.unmount()) };
}

describe("useOfflineStudentRoute", () => {
  it("offline, the browser's person gets the editor of the work, which stays when the network returns", async () => {
    const h = harness(WORK, UNAVAILABLE);
    await h.render(UNAVAILABLE);
    expect(h.host.textContent).toBe("UREDNIK");
    await act(async () => { network(true); });
    expect(h.host.textContent).toBe("UREDNIK");
    // The editor keeps its page: the session is not read again under it.
    expect(readSession).not.toHaveBeenCalled();
    h.unmount();
  });

  it("back online on the desk, the session is read again and a signed-in answer leaves the offline page", async () => {
    const h = harness("/student/moji-zadaci", UNAVAILABLE);
    await h.render(UNAVAILABLE);
    expect(h.host.textContent).toBe("STOL");
    readSession.mockImplementation(async () => ({ kind: "signedIn", session: { role: "student", roles: ["student"] } }));
    await act(async () => { network(true); });
    await act(async () => { await Promise.resolve(); });
    expect(readSession).toHaveBeenCalledTimes(1);
    expect(h.host.textContent).toBe("ZASLON-SESIJE");
    h.unmount();
  });

  it("a signed-in answer records its person; Bor's answer means a later cold start names nobody", async () => {
    online = true;
    const signedIn: SessionRead = { kind: "signedIn", session: { role: "student", roles: ["student"] } as never };
    notePagePerson("b".repeat(64));
    const h = harness("/student/moji-zadaci", signedIn);
    await h.render(signedIn);
    expect(localStorage.getItem(PERSON_KEY)).toBe("b".repeat(64));
    h.unmount();
    online = false;
    const cold = harness(WORK, UNAVAILABLE);
    await cold.render(UNAVAILABLE);
    expect(cold.host.textContent).toBe("ZASLON-SESIJE");
    cold.unmount();
    // A signed-out answer forgets the record.
    const out = harness(WORK, { kind: "signedOut" });
    await out.render({ kind: "signedOut" });
    expect(localStorage.getItem(PERSON_KEY)).toBeNull();
    out.unmount();
  });

  it("online, a session that cannot be read keeps the host's screen", async () => {
    online = true;
    const h = harness(WORK, UNAVAILABLE);
    await h.render(UNAVAILABLE);
    expect(h.host.textContent).toBe("ZASLON-SESIJE");
    h.unmount();
  });

  it("after a sign-out, offline, nothing opens", async () => {
    endAfterLogout(localStorage, SESSION.tag, null);
    forgetPersonOnDevice(localStorage, null);
    const h = harness(WORK, UNAVAILABLE);
    await h.render(UNAVAILABLE);
    expect(h.host.textContent).toBe("ZASLON-SESIJE");
    h.unmount();
  });

  it("a session without a role, a signed-out session, one still loading and another route keep the usual screens", async () => {
    for (const [route, session] of [
      [WORK, { kind: "unavailable", noRole: true }], [WORK, { kind: "signedOut" }], [WORK, null], ["/student/moji-kolegiji", UNAVAILABLE],
    ] as const) {
      const h = harness(route, session);
      await h.render(session);
      expect(h.host.textContent, `${route} ${JSON.stringify(session)}`).toBe("ZASLON-SESIJE");
      h.unmount();
    }
  });
});

describe("OfflineStudentHost", () => {
  it("mounts the desk or the editor itself, with the student's role and no name or institution; the desk sits in a main with the offline note", async () => {
    online = false;
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => { root.render(createElement(OfflineStudentHost, { base: "/aplikacija", route: offlineStudentRoute("/student/moji-zadaci")! })); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    expect(host.querySelector("main#sadrzaj [data-probe]")?.textContent).toBe("STOL|student|null|null|/student/moji-zadaci");
    expect(host.querySelector('main [role="status"]')).not.toBeNull();
    await act(async () => { root.render(createElement(OfflineStudentHost, { base: "/aplikacija", route: offlineStudentRoute(WORK)! })); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    // The workspace brings its own main and its own note.
    expect(host.querySelector("main")).toBeNull();
    expect(host.querySelector("[data-probe]")?.textContent).toBe("UREDNIK|11111111-1111-4111-8111-111111111111|student|null|/student/radni-prostor/[assignmentId]");
    act(() => root.unmount());
  });
});
