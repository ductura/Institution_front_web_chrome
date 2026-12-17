// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { UsersPanel } from "./InstitutionPanels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };
const PERSON = "11111111-1111-4111-8111-111111111111";
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });

it("keeps the successful revocation and tells the administrator which obligations still await transfer", async () => {
  vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => Response.json(init?.method === "POST"
    ? { revoked: true, pendingTransfer: {
      mentorships: [{ mentorshipId: PERSON, workType: "master_thesis", startedAt: "2026-12-01T10:00:00.000Z" }],
      committees: [], courses: [{ courseId: PERSON, name: "Izmišljeni kolegij", academicYear: "2026/2027", holder: true }],
    } }
    : { pending: [], confirmed: [{ personId: PERSON, name: { givenName: "Ana", familyName: "Izmišljena" }, confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false }] })));
  const host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  await act(async () => { root?.render(createElement(UsersPanel)); });
  const t = messagesHr.teacherRoles;
  const button = (label: string) => [...host.querySelectorAll("button")].find((item) => item.textContent === label)!;
  await act(async () => { button(t.revokeAction).click(); });
  await act(async () => { [...host.querySelectorAll("dialog button")].find((item) => item.textContent === t.revokeAction)!.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
  expect(host.textContent).toContain(t.outcome.revoked);
  expect(host.textContent).toContain("Za prijenos još ostaju: mentorstva 1, članstva u povjerenstvima 0, kolegiji 1.");
  expect(host.textContent).not.toContain(t.outcome.unknownRevoke);
});

it("reports progress, then keeps a known success even when refreshing the list fails", async () => {
  let change!: (response: Response) => void;
  let refresh!: (response: Response) => void;
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({ pending: [], confirmed: [{
      personId: PERSON, name: { givenName: "Ana", familyName: "Izmišljena" },
      confirmedAt: "2026-12-01T10:00:00.000Z", forReview: false,
    }] }))
    .mockReturnValueOnce(new Promise<Response>(resolve => { change = resolve; }))
    .mockReturnValueOnce(new Promise<Response>(resolve => { refresh = resolve; }));
  vi.stubGlobal("fetch", request);
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(createElement(UsersPanel)); });
  const t = messagesHr.teacherRoles;
  const revoke = (selector: string) => [...host.querySelectorAll<HTMLButtonElement>(selector)].find(item => item.textContent === t.revokeAction)!;
  await act(async () => revoke("button").click());
  await act(async () => revoke("dialog button").click());
  expect(host.querySelector("dialog [role=status]")?.textContent).toContain("Opoziv uloge");
  await act(async () => change(Response.json({ revoked: true })));
  expect(document.activeElement).toBe(host.querySelector("[role=status]")?.parentElement);
  expect(host.querySelector("[role=status]")?.textContent).toContain("Ana Izmišljena");
  expect(host.textContent).toContain(t.outcome.revoked);
  await act(async () => refresh(new Response(null, { status: 503 })));
  expect(host.textContent).toContain(t.outcome.revoked);
  expect(host.querySelector("[role=alert]")?.textContent).toContain(t.unavailable);
  expect(request).toHaveBeenCalledTimes(3);
});
