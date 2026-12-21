// @vitest-environment jsdom
// NF-A-MENTOR-PRIJENOS-WEB in the browser: react-dom/client over a stubbed fetch with invented answers.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { UsersPanel } from "../InstitutionPanels";
import { mentorTransferMessages as m } from "./messages.hr";
import { SubstitutionRequests } from "./SubstitutionRequests";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const OLD = "11111111-1111-4111-8111-111111111111";
const NEW = "22222222-2222-4222-8222-222222222222";
const SUB = "33333333-3333-4333-8333-333333333333";
const ROLES = { pending: [], confirmed: [
  { personId: OLD, name: { givenName: "Ana", familyName: "Ogledna" }, confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false },
  { personId: NEW, name: { givenName: "Ivo", familyName: "Primjer" }, confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false },
] };
const PENDING = {
  mentorships: [{ mentorshipId: SUB, workType: "master_thesis", startedAt: "2026-12-01T10:00:00.000Z" }],
  committees: [{ documentId: "doc-1", role: "member" }],
  courses: [{ courseId: SUB, name: "Ogledni kolegij", academicYear: "2026/2027", holder: true }],
};
const request = (over: Record<string, unknown> = {}) => ({
  substitutionId: SUB, part: "admin", mentorshipId: OLD, assignmentId: null, studentId: null, workType: "bachelor_thesis", mentorId: OLD,
  mentorName: { givenName: "Ana", familyName: "Ogledna" }, substituteId: NEW, substituteName: { givenName: "Ivo", familyName: "Primjer" },
  startsAt: "2026-12-20T00:00:00.000Z", endsAt: "2026-12-27T00:00:00.000Z", status: "pending", proposedAt: "2026-12-10T10:00:00.000Z", decidedAt: null, endedAt: null, ...over,
});

let root: Root | undefined;
let host: HTMLElement;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; root = undefined; vi.unstubAllGlobals(); });
async function mount(component: Parameters<typeof createElement>[0]) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(component)); });
  await settle();
}
type Handler = (url: string, method: string, body: unknown) => Response | Promise<Response>;
function route(handler: Handler) {
  const seen: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(req.url, "http://localhost").pathname;
    const text = await req.text();
    const body = text === "" ? undefined : JSON.parse(text);
    seen.push({ url, method: req.method, body });
    return handler(url, req.method, body);
  });
  return seen;
}
const button = (label: string | RegExp, scope: ParentNode = host) =>
  [...scope.querySelectorAll("button")].find((b) => (typeof label === "string" ? b.textContent === label || b.getAttribute("aria-label") === label : label.test(b.textContent ?? "") || label.test(b.getAttribute("aria-label") ?? "")))!;
const menuItem = (label: string) => [...document.querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.trim() === label)!;
const click = (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const text = () => host.textContent ?? "";
const violations = async () => (await axe.run(host, { rules: { "color-contrast": { enabled: false } } })).violations;

describe("Prijenos nakon opoziva uloge", () => {
  async function revoke(extra?: Handler) {
    const seen = route((url, method, body) => {
      if (url.endsWith("/role-revocation")) return Response.json({ revoked: true, pendingTransfer: PENDING });
      if (url.endsWith("/institution/teachers")) return Response.json(ROLES);
      return extra?.(url, method, body) ?? new Response(null, { status: 404 });
    });
    await mount(UsersPanel);
    await click(button(messagesHr.teacherRoles.revokeAction));
    await click(button(messagesHr.teacherRoles.revokeAction, host.querySelector("dialog")!));
    await settle();
    return seen;
  }

  it("shows the open mentorships and courses, offers only the other confirmed teacher, and has no axe findings", async () => {
    await revoke();
    const panel = host.querySelector(`section[aria-label="${m.transfer.mentorships}"]`)!;
    expect(panel.textContent).toContain("Diplomski rad");
    expect(text()).toContain("Ogledni kolegij");
    expect(text()).toContain(m.transfer.coursesUnavailable);
    const options = [...host.querySelectorAll("select option")].map((o) => o.textContent);
    expect(options).toContain("Ivo Primjer");
    expect(options).not.toContain("Ana Ogledna");
    expect(await violations()).toEqual([]);
  });

  it("moves nothing before the confirmation, then sends the chosen teacher and reads the remainder again", async () => {
    let moved = false;
    const seen = await revoke((url, method) => {
      if (url.endsWith("/mentorship-transfer") && method === "POST") { moved = true; return Response.json({ transferId: SUB, mentorships: 1, committees: 1 }); }
      if (url.endsWith("/mentorship-transfer")) return Response.json({ mentorships: [], committees: [], courses: PENDING.courses });
      return new Response(null, { status: 404 });
    });
    const select = host.querySelector("select") as HTMLSelectElement;
    await act(async () => { select.value = NEW; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await click(button(m.transfer.action));
    expect(moved).toBe(false);
    expect(host.querySelector("dialog")?.textContent).toContain("Ivo Primjer");
    await click(button(m.transfer.dialog.confirm, host.querySelector("dialog")!));
    await settle();
    expect(seen.find((s) => s.method === "POST" && s.url.endsWith("/mentorship-transfer"))?.body).toEqual({ toTeacherId: NEW });
    expect(text()).toContain("Preneseno: mentorstva 1, mjesta u povjerenstvima 1.");
    expect(text()).toContain("Sva mentorstva i mjesta u povjerenstvima su prenesena.");
    expect(host.querySelector(`section[aria-label="${m.transfer.mentorships}"]`)).toBeNull();
  });

  it("a refused transfer (403) says so and does not claim a move", async () => {
    await revoke((url, method) => url.endsWith("/mentorship-transfer") && method === "POST" ? Response.json({ error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 }, { status: 403 }) : new Response(null, { status: 404 }));
    const select = host.querySelector("select") as HTMLSelectElement;
    await act(async () => { select.value = NEW; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await click(button(m.transfer.action));
    await click(button(m.transfer.dialog.confirm, host.querySelector("dialog")!));
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toContain(m.transfer.outcome.forbidden);
    expect(text()).not.toContain("Preneseno:");
    expect(host.querySelector(`section[aria-label="${m.transfer.mentorships}"]`)).not.toBeNull();
  });
});

describe("Zahtjevi za privremenu zamjenu", () => {
  it("shows the loading state first", async () => {
    vi.stubGlobal("fetch", () => new Promise(() => undefined));
    await mount(SubstitutionRequests);
    expect(host.querySelector("[role=status]")?.textContent).toBe(m.requests.loading);
  });

  it("an empty list says nobody waits, not that something failed", async () => {
    route(() => Response.json({ substitutions: [] }));
    await mount(SubstitutionRequests);
    expect(text()).toContain(m.requests.empty);
    expect(host.querySelector("[role=alert]")).toBeNull();
    expect(await violations()).toEqual([]);
  });

  it("a failed read is an error with a retry, not an empty list", async () => {
    let fail = true;
    route(() => fail ? new Response(null, { status: 503 }) : Response.json({ substitutions: [request()] }));
    await mount(SubstitutionRequests);
    expect(host.querySelector("[role=alert]")?.textContent).toContain(m.requests.unavailable);
    expect(text()).not.toContain(m.requests.empty);
    fail = false;
    await click(button(m.requests.retry));
    await settle();
    expect(text()).toContain("Ana Ogledna");
  });

  it("lists the pending request without any work content and confirms it, then reads the list again", async () => {
    let decided = false;
    const seen = route((url) => url.endsWith("/decision")
      ? ((decided = true), Response.json({ substitutionId: SUB, status: "scheduled" }))
      : Response.json({ substitutions: decided ? [] : [request(), request({ substitutionId: NEW, status: "active" })] }));
    await mount(SubstitutionRequests);
    expect(host.querySelectorAll("li")).toHaveLength(1);
    expect(text()).toContain("Završni rad");
    expect(await violations()).toEqual([]);
    await click(button("Potvrdi zamjenu za Ana Ogledna"));
    await settle();
    expect(seen.find((s) => s.url.endsWith("/decision"))?.body).toEqual({ decision: "confirm" });
    expect(text()).toContain(m.requests.outcome.confirmed);
    expect(text()).toContain(m.requests.empty);
  });

  it("names the last day the substitution covers, because the end it is sent with is not covered", async () => {
    route(() => Response.json({ substitutions: [request({ startsAt: "2026-12-19T23:00:00.000Z", endsAt: "2026-12-26T23:00:00.000Z" })] }));
    await mount(SubstitutionRequests);
    expect(text()).toContain("20. prosinca 2026.");
    expect(text()).toContain("26. prosinca 2026.");
    expect(text()).not.toContain("27. prosinca");
  });

  it("names a one-day substitution by its one day", async () => {
    route(() => Response.json({ substitutions: [request({ startsAt: "2026-12-19T23:00:00.000Z", endsAt: "2026-12-20T23:00:00.000Z" })] }));
    await mount(SubstitutionRequests);
    expect(text()).toContain(m.requests.rowDetailDay.replace("{substitute}", "Ivo Primjer").replace("{from}", "20. prosinca 2026."));
    expect(text().split("prosinca")).toHaveLength(2);
  });

  /** Declining sits one step behind the row's quiet action, in its "Više" menu, and asks first. */
  const openDecline = async () => {
    await click(button("Više za zamjenu: Ana Ogledna"));
    await click(menuItem("Odbij zamjenu za Ana Ogledna"));
  };
  const dialog = () => host.querySelector("dialog[open]");
  const decline = async () => {
    await openDecline();
    await click(button(m.requests.declineDialog.confirm, dialog()!));
  };

  it("sends no refusal before it is confirmed, and none after giving up", async () => {
    const seen = route((url) => url.endsWith("/decision")
      ? Response.json({ substitutionId: SUB, status: "declined" })
      : Response.json({ substitutions: [request()] }));
    await mount(SubstitutionRequests);
    const sent = () => seen.filter((s) => s.url.endsWith("/decision")).map((s) => s.body);
    await openDecline();
    expect(dialog()!.textContent).toContain("Ana Ogledna");
    expect(await violations()).toEqual([]);
    expect(sent()).toEqual([]);
    await click(button(m.requests.declineDialog.cancel, dialog()!));
    expect(dialog()).toBeNull();
    expect(sent()).toEqual([]);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    await decline();
    await settle();
    expect(sent()).toEqual([{ decision: "decline" }]);
  });

  it("a declined request says declined, and a 409 says it was already decided", async () => {
    let status = 200;
    route((url) => url.endsWith("/decision")
      ? status === 200 ? Response.json({ substitutionId: SUB, status: "declined" }) : Response.json({ error: "conflict", code: "conflict", messageKey: "errors.conflict", status }, { status })
      : Response.json({ substitutions: [request()] }));
    await mount(SubstitutionRequests);
    await decline();
    await settle();
    expect(text()).toContain(m.requests.outcome.declined);
    status = 409;
    // The menu ignores a press right after it closed (the press that closed it).
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    await decline();
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toContain(m.requests.outcome.settled);
    expect(text()).not.toContain(m.requests.outcome.declined);
  });

  it("a 403 on the list is the plain 'administrators only' state", async () => {
    route(() => Response.json({ error: "forbidden", code: "forbidden", messageKey: "errors.forbidden", status: 403 }, { status: 403 }));
    await mount(SubstitutionRequests);
    expect(host.querySelector("[role=alert]")?.textContent).toContain(m.requests.denied);
  });
});
