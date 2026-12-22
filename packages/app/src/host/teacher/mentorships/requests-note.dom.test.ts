// @vitest-environment jsdom
// ARH-G5: the outcome of a decision on a mentorship request stays on the page after the page has read itself again.
// The read takes the card down, so a note kept in the card was gone before anyone could read it. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";
import { messagesHr as pageText } from "../../../../../../locales/hr";
import { stubCall, type LooseReply } from "../../shared/api-call-stub";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
const { default: MentorshipsPage } = await import("./MentorshipsPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const t = messagesHr.mentorshipRequests;
const REQUEST = "11111111-1111-4111-8111-111111111111";
const WAITING = { requestId: REQUEST, student: { givenName: "Ana", familyName: "Oglednić" }, workType: "bachelor_thesis", requestedAt: "2026-11-02T09:00:00.000Z" };
const ok = (body: unknown): LooseReply => ({ ok: true, status: 200, body });
const refused = (status: number, code: string): LooseReply => ({ ok: false, status, code });

/** A server that forgets the request once it has decided on it. The reads stop until `release` where a test holds them. */
function server(decision: LooseReply, options: { list?: () => LooseReply; works?: () => LooseReply } = {}) {
  let open = true;
  let reads = 0;
  let gate: Promise<void> | null = null;
  let release = () => {};
  const requests = stubCall<never>(async (id: string) => {
    if (id === "teacher.mentorship-requests.get") {
      reads += 1;
      if (gate !== null) await gate;
      return options.list?.() ?? ok({ requests: open ? [WAITING] : [] });
    }
    open = false;
    return decision;
  });
  return {
    props: { requests: () => requests, works: () => stubCall<never>(async () => options.works?.() ?? ok({ works: [] })),
      substitutions: () => stubCall<never>(async () => ok({ substitutions: [] })) },
    reads: () => reads,
    hold: () => { gate = new Promise((done) => { release = done; }); },
    release: () => { gate = null; release(); },
  };
}

describe("the outcome of a decision outlives the read that follows it", () => {
  let root: Root;
  let host: HTMLDivElement;
  const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((done) => setTimeout(done, 0)); });
  const button = (name: string) => [...document.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
  const press = async (name: string) => { const found = button(name); expect(found, name).toBeDefined(); await act(async () => found!.click()); await settle(); };
  const open = async (props: object) => { await act(async () => root.render(h(MentorshipsPage, props))); await settle(); };
  beforeEach(() => { window.location.hash = "#zahtjevi"; host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; window.location.hash = ""; });

  it.each([
    ["approve", ok({ requestId: REQUEST, state: "approved", mentorshipId: "22222222-2222-4222-8222-222222222222" }), t.approved],
    ["decline", ok({ requestId: REQUEST, state: "declined" }), t.declined],
    ["approve", refused(409, "conflict"), t.alreadyDecided],
  ] as const)("%s: the note is there once the page has read again", async (decision, answer, message) => {
    const api = server(answer);
    await open(api.props);
    expect(host.textContent).not.toContain(message);
    api.hold();
    if (decision === "approve") await press(`${t.approve}: Ana Oglednić`);
    else { await press(`${t.decline}: Ana Oglednić`); await press(t.confirmDecline); }
    // The page is reading again and the card is not there: this is where the note used to be lost.
    expect(api.reads()).toBe(2);
    expect(host.querySelector("#zahtjevi")).toBeNull();
    api.release();
    await settle();
    expect(host.querySelector("#zahtjevi")!.textContent).toContain(message);
    expect(host.querySelector("[data-testid=mentorship-request]")).toBeNull();
  });

  it("says what was decided even when the page cannot be read again", async () => {
    let failing = false;
    const api = server(ok({ requestId: REQUEST, state: "declined" }), { works: () => failing ? refused(503, "unavailable") : ok({ works: [] }) });
    await open(api.props);
    failing = true;
    await press(`${t.decline}: Ana Oglednić`);
    await press(t.confirmDecline);
    expect(host.textContent).toContain(pageText.mentoredWorks.unavailable);
    expect(host.textContent).toContain(t.declined);
  });

  it("a new decision takes the earlier note away before the server answers", async () => {
    const api = server(refused(503, "unavailable"), { list: () => ok({ requests: [WAITING] }) });
    await open(api.props);
    await press(`${t.approve}: Ana Oglednić`);
    expect(host.querySelectorAll("#zahtjevi [role=alert]")).toHaveLength(1);
    act(() => button(`${t.approve}: Ana Oglednić`)!.click());
    expect(host.querySelectorAll("#zahtjevi [role=alert]")).toHaveLength(0);
    await settle();
  });

  it("the retry of a failed list asks the server again", async () => {
    let failing = true;
    const api = server(ok({}), { list: () => failing ? refused(503, "unavailable") : ok({ requests: [WAITING] }) });
    await open(api.props);
    expect(host.textContent).toContain(t.unavailable);
    failing = false;
    await press(t.retry);
    expect(api.reads()).toBe(2);
    expect(host.textContent).not.toContain(t.unavailable);
    expect(button(`${t.approve}: Ana Oglednić`)).toBeDefined();
  });
});
