// @vitest-environment jsdom
// IDN-7: "Rok uloge" and "Osoba odlazi". One request per decision, the server's own numbers after an
// offboarding, and an unknown outcome never called a success. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import { UsersPanel } from "../InstitutionPanels";
import { mentorTransferMessages } from "../mentor-transfer/messages.hr";
import { personActionMessages as t } from "./messages.hr";
import { expiryInstant } from "./person-actions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const EVA = "33333333-3333-4333-8333-333333333333";
const IVO = "44444444-4444-4444-8444-444444444444";
const LISTS = { pending: [], confirmed: [{ personId: EVA, name: { givenName: "Eva", familyName: "Zamišljena" }, confirmedAt: "2026-10-02T08:00:00.000Z", forReview: false }] };

let root: Root | undefined;
let host: HTMLElement;
let writes: { path: string; body: unknown }[] = [];
const NOTHING = { mentorships: [], committees: [], courses: [] };
const HELD = {
  mentorships: [{ mentorshipId: "66666666-6666-4666-8666-666666666666", workType: "master_thesis", startedAt: "2026-10-05T08:00:00.000Z" }],
  committees: [],
  courses: [{ courseId: "77777777-7777-4777-8777-777777777777", name: "Ogledni kolegij", academicYear: "2026/2027", holder: true }],
};
let lists = LISTS;
let preview: () => Response = () => Response.json(NOTHING);
let answer: () => Response = () => Response.json({ changed: true });

async function show() {
  writes = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "POST") {
      writes.push({ path: new URL(String(input), "https://ductura.example.invalid").pathname, body: JSON.parse(String(init.body)) });
      return answer();
    }
    return String(input).includes("transfer") ? preview() : Response.json(lists);
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(UsersPanel)); });
}

const button = (label: string, within = "") => [...host.querySelectorAll<HTMLButtonElement>(`${within} button`)].find((b) => b.textContent === label)!;
const click = (b: HTMLButtonElement) => act(async () => { b.click(); });
async function type(selector: string, value: string) {
  const input = host.querySelector<HTMLInputElement>(selector)!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
}
const reason = 'dialog input:not([type="date"])';

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  answer = () => Response.json({ changed: true });
  preview = () => Response.json(NOTHING);
  lists = LISTS;
});

describe("expiryInstant", () => {
  const now = new Date("2026-10-01T10:00:00.000Z");
  it("ends the day on Zagreb's clock, on both sides of each clock change", () => {
    expect(expiryInstant("2026-10-24", now)).toBe("2026-10-24T21:59:59.000Z");
    expect(expiryInstant("2026-10-25", now)).toBe("2026-10-25T22:59:59.000Z");
    expect(expiryInstant("2027-03-27", now)).toBe("2027-03-27T22:59:59.000Z");
    expect(expiryInstant("2027-03-28", now)).toBe("2027-03-28T21:59:59.000Z");
  });
  it("takes today until Zagreb's day is over", () => {
    expect(expiryInstant("2026-12-26", new Date("2026-12-26T22:59:00.000Z"))).toBe("2026-12-26T22:59:59.000Z");
    expect(expiryInstant("2026-12-26", new Date("2026-12-26T23:00:00.000Z"))).toBeNull();
  });
  it("takes no past, empty or impossible day", () => {
    for (const day of ["2026-09-30", "", "2027-02-30"]) expect(expiryInstant(day, now)).toBeNull();
  });
});

describe("Osoba odlazi", () => {
  it("asks for a reason and a confirmation, then shows the server's numbers", async () => {
    await show();
    await click(button(t.leaveAction));
    expect(writes).toEqual([]);
    await click(button(t.leave.confirm, "dialog"));
    expect(writes).toEqual([]);
    expect(host.textContent).toContain(t.leave.reasonRequired);
    answer = () => Response.json({ offboardingId: "55555555-5555-4555-8555-555555555555", revokedRoles: 1, closedSessions: 2 });
    await type(reason, " Kraj ugovora ");
    await click(button(t.leave.confirm, "dialog"));
    expect(writes).toEqual([{ path: `/api/v1/institution/admin/people/${EVA}/offboarding`, body: { reason: "Kraj ugovora" } }]);
    expect(host.textContent).toContain(t.leave.done.replace("{roles}", "1").replace("{sessions}", "2"));
  });
  it("never calls an unanswered request done", async () => {
    await show();
    answer = () => new Response(null, { status: 503 });
    await click(button(t.leaveAction));
    await type(reason, "Kraj ugovora");
    await click(button(t.leave.confirm, "dialog"));
    expect(host.textContent).toContain(t.outcome.unknown);
    expect(button(t.check, "dialog")).toBeDefined();
    expect(writes).toHaveLength(1);
  });
});

describe("obveze osobe", () => {
  const counts = t.duties.counts.replace("{mentorships}", "1").replace("{committees}", "0").replace("{courses}", "1");
  it("shows the counts and what to do, before either decision", async () => {
    preview = () => Response.json(HELD);
    await show();
    await click(button(t.leaveAction));
    expect(host.textContent).toContain(counts);
    expect(host.textContent).toContain(t.duties.leave);
    await click(button(t.cancel, "dialog"));
    await click(button(t.expiryAction));
    expect(host.textContent).toContain(t.duties.expiry);
    expect(writes).toEqual([]);
  });
  it("says a failed read and shows no zero", async () => {
    preview = () => new Response(null, { status: 503 });
    await show();
    await click(button(t.leaveAction));
    expect(host.textContent).toContain(t.duties.unavailable);
    expect(host.textContent).not.toContain("Otvorena mentorstva");
    expect(host.textContent).not.toContain(t.duties.none);
  });
  it("says when there is nothing to transfer", async () => {
    await show();
    await click(button(t.leaveAction));
    expect(host.textContent).toContain(t.duties.none);
  });
  it("opens the transfer after a departure", async () => {
    preview = () => Response.json(HELD);
    await show();
    answer = () => Response.json({ offboardingId: "55555555-5555-4555-8555-555555555555", revokedRoles: 1, closedSessions: 0 });
    await click(button(t.leaveAction));
    await type(reason, "Kraj ugovora");
    await click(button(t.leave.confirm, "dialog"));
    expect(host.textContent).toContain(mentorTransferMessages.transfer.title);
    expect(host.textContent).toContain("Ogledni kolegij");
  });
});

describe("prijenos nakon odlaska", () => {
  const gone = { offboardingId: "55555555-5555-4555-8555-555555555555", revokedRoles: 1, closedSessions: 0 };
  const panels = () => [...host.querySelectorAll("h2")].filter((h) => h.textContent === mentorTransferMessages.transfer.title).length;
  const depart = async (name: string) => {
    await click(host.querySelector<HTMLButtonElement>(`button[aria-label="${t.moreFor.replace("{name}", name)}"]`)!);
    const own = host.querySelector(`[role="group"][aria-label="${t.moreFor.replace("{name}", name)}"]`)!;
    await click([...own.querySelectorAll("button")].find((b) => b.textContent === t.leaveAction)!);
    await type(reason, "Kraj ugovora");
    await click(button(t.leave.confirm, "dialog"));
  };

  it("keeps the first person's transfer when a second one leaves, and focuses the result", async () => {
    preview = () => Response.json(HELD);
    lists = { ...LISTS, confirmed: [...LISTS.confirmed, { ...LISTS.confirmed[0]!, personId: IVO, name: { givenName: "Ivo", familyName: "Primjer" } }] };
    await show();
    answer = () => Response.json(gone);
    await depart("Eva Zamišljena");
    await depart("Ivo Primjer");
    expect(panels()).toBe(2);
    expect(document.activeElement?.textContent).toContain("Odlazak je proveden");
  });
  it("offers the transfer once the check shows the person is gone", async () => {
    preview = () => Response.json(HELD);
    await show();
    answer = () => new Response(null, { status: 503 });
    await depart("Eva Zamišljena");
    expect(panels()).toBe(0);
    lists = { ...LISTS, confirmed: [] };
    await click(button(t.check, "dialog"));
    expect(panels()).toBe(1);
    expect(document.activeElement?.textContent).toContain(t.checked);
  });
  it("says after the check that duties are unknown when they could never be read", async () => {
    preview = () => new Response(null, { status: 503 });
    await show();
    answer = () => new Response(null, { status: 503 });
    await depart("Eva Zamišljena");
    lists = { ...LISTS, confirmed: [] };
    await click(button(t.check, "dialog"));
    expect(document.activeElement?.textContent).toContain(`${t.checked} ${t.duties.unavailable}`);
  });
  it("offers one transfer when an unconfirmed departure is followed by a revocation", async () => {
    preview = () => Response.json(HELD);
    await show();
    answer = () => new Response(null, { status: 503 });
    await depart("Eva Zamišljena");
    await click(button(t.check, "dialog"));
    answer = () => {
      lists = { ...LISTS, confirmed: [] };
      return Response.json({ revoked: true, pendingTransfer: HELD });
    };
    await click(button(messagesHr.teacherRoles.revokeAction));
    await click(button(messagesHr.teacherRoles.revokeAction, "dialog"));
    expect(panels()).toBe(1);
  });
  it("offers none while the person is still confirmed", async () => {
    preview = () => Response.json(HELD);
    await show();
    answer = () => new Response(null, { status: 503 });
    await depart("Eva Zamišljena");
    await click(button(t.check, "dialog"));
    expect(panels()).toBe(0);
  });
  it("says why one's own departure is refused", async () => {
    await show();
    answer = () => new Response(null, { status: 403 });
    await depart("Eva Zamišljena");
    expect(host.textContent).toContain(t.leave.forbidden);
  });
});

describe("Rok uloge", () => {
  it("removes the date with a null and no reason", async () => {
    await show();
    await click(button(t.expiryAction));
    await click(button(t.expiry.remove, "dialog"));
    expect(writes).toEqual([{ path: `/api/v1/institution/admin/people/${EVA}/roles/teacher/expiry`, body: { expiresAt: null, reason: null } }]);
    expect(host.textContent).toContain(t.expiry.removed);
  });
  it("sends no request for an empty date", async () => {
    await show();
    await click(button(t.expiryAction));
    await click(button(t.expiry.set, "dialog"));
    expect(writes).toEqual([]);
    expect(host.textContent).toContain(t.expiry.dayInvalid);
  });
});

describe("texts", () => {
  it("hold no forbidden term (Ductus PRODUCT §5)", () => {
    const all = (value: unknown): string[] => typeof value === "string" ? [value] : Object.values(value as object).flatMap(all);
    for (const text of all(t)) expect(findForbiddenTerms(text)).toEqual([]);
  });
});
