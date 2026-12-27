// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }));

import { navFor } from "../../../../../../src/components/shell/nav.ts";
import { me } from "../../../../e2e/fixtures/me";
import { forgetPersonOnDevice } from "../../../../../../src/client/device-forget.ts";
import { readShellSession } from "../../shell-session";
import { HOME_KEY } from "../../student/home/stored";
import { ANCHORS, FirstVisit, type FirstVisitRole } from "./FirstVisit";
import { firstVisitText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const mount = async (role: FirstVisitRole) => { await act(async () => root.render(createElement(FirstVisit, { role }))); };
const bubble = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (name: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === name);
const remembered = () => JSON.parse(localStorage.getItem(HOME_KEY) ?? "{}");

/** The shell reads the session of this invented person, as SignedInHost does before it draws a page. */
const signIn = async (journalScope: string | null) => {
  const body = journalScope === null ? { error: "unauthorized", code: "unauthorized" } : me({ roles: ["teacher"], journalScope });
  await readShellSession((async () => new Response(JSON.stringify(body), { status: journalScope === null ? 401 : 200, headers: { "content-type": "application/json" } })) as typeof fetch);
};
const ANA = "a".repeat(64);
const BOR = "b".repeat(64);

beforeEach(async () => { await signIn(ANA); host = document.body.appendChild(document.createElement("div")); root = createRoot(host); window.history.replaceState(null, "", "/"); });
afterEach(() => { act(() => root.unmount()); document.body.replaceChildren(); localStorage.clear(); });

describe("ZAJ-2: the first-visit tour of the teacher and the administrator", () => {
  it.each(["teacher", "admin"] as const)("walks through every step of the %s and remembers its own close", async (role) => {
    await mount(role);
    expect(bubble()?.textContent).toContain(t[role][0]!.title);
    for (let i = 1; i < t[role].length; i++) await act(async () => button(t.text.next)!.click());
    expect(bubble()?.textContent).toContain(t[role].at(-1)!.title);
    await act(async () => button(t.text.done)!.click());
    expect(bubble()).toBeNull();
    expect(remembered()).toEqual({ [`intro-${role}`]: "done" });
  });

  it("EF-219: goes on from the step it was skipped at", async () => {
    await mount("teacher");
    await act(async () => button(t.text.next)!.click());
    await act(async () => button(t.text.skip)!.click());
    window.history.pushState(null, "", "/nastavnik/moji-kolegiji?vodic=1");
    await mount("teacher");
    expect(bubble()?.textContent).toContain(t.teacher[1]!.title);
  });

  it("EF-219: never hands one teacher's step to another on the same browser", async () => {
    await mount("teacher");
    await act(async () => button(t.text.next)!.click());
    await act(async () => button(t.text.skip)!.click());
    forgetPersonOnDevice();
    await signIn(BOR);
    window.history.pushState(null, "", "/nastavnik/moji-kolegiji?vodic=1");
    await mount("teacher");
    expect(bubble()?.textContent).toContain(t.teacher[0]!.title);
  });

  it("does not open for a role that has closed it, and the other role is not affected", async () => {
    localStorage.setItem(HOME_KEY, JSON.stringify({ "intro-teacher": "done" }));
    await mount("teacher");
    expect(bubble()).toBeNull();
    await mount("admin");
    expect(bubble()?.textContent).toContain(t.admin[0]!.title);
  });

  it("opens once more on ?vodic=1 and leaves the address", async () => {
    localStorage.setItem(HOME_KEY, JSON.stringify({ "intro-teacher": "done" }));
    window.history.replaceState(null, "", "/nastavnik/moji-kolegiji?vodic=1");
    await mount("teacher");
    expect(bubble()?.textContent).toContain(t.teacher[0]!.title);
    expect(window.location.search).toBe("");
  });

  it("points every path step at a place of that role's rail, one for one with the words", () => {
    for (const role of ["teacher", "admin"] as const) {
      expect(ANCHORS[role]).toHaveLength(t[role].length);
      const hrefs = navFor(role).map((item) => item.href);
      for (const a of ANCHORS[role]) if (a.path !== undefined) expect(hrefs).toContain(a.path);
    }
  });

  it("lights the rail place and puts the bubble beside it", async () => {
    const nav = document.body.appendChild(document.createElement("nav"));
    nav.setAttribute("aria-label", "Glavna navigacija");
    const link = nav.appendChild(document.createElement("a"));
    link.href = "/aplikacija/nastavnik/moji-kolegiji";
    link.getBoundingClientRect = () => ({ x: 0, y: 40, left: 0, top: 40, right: 60, bottom: 80, width: 60, height: 40, toJSON: () => ({}) });
    await mount("teacher");
    expect(bubble()?.dataset.placed).toBe("beside");
  });
});
