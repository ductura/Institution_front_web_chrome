// @vitest-environment jsdom
// The page reads again after a decision. When that read fails, the note of the recorded decision and the list stay,
// with a word that the view is not fresh. Every name, id and time is invented.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DeadlineRequest } from "../../../../../../src/client/deadline-requests";
import { HostContext, type HostValue } from "../../context";
import { actionsHr } from "../../shared/actions/messages.hr";
import N13Extensions from "./Extensions";
import { FAKE_DATA, fakeN13Port } from "./fake-port";
import { n13Messages as t } from "./messages.hr";
import type { N13Read } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const PENDING: DeadlineRequest = {
  id: "r-1", studentId: "s-1", kind: "extension", proposedAt: "2026-11-20T22:59:00.000Z", reason: "Ogledni razlog.", reasonId: null, state: "pending",
  response: null, decidedBy: null, createdAt: "2026-11-06T09:00:00.000Z", decidedAt: null, recordId: null,
};
const READY: N13Read = { kind: "ready", data: FAKE_DATA };
const DOWN: N13Read = { kind: "unavailable" };

describe("N13Extensions when the read after an action fails", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  function page(answers: N13Read[]) {
    const read = vi.fn(async () => answers.shift() ?? DOWN);
    const port = { ...fakeN13Port(), read };
    const props = {
      port, readLate: (async () => ({ kind: "ready", exceptions: [] })) as never,
      readRequests: (async () => ({ kind: "ready", requests: [PENDING] })) as never,
      decideRequest: (async () => ({ kind: "odluceno", request: { ...PENDING, state: "approved" } })) as never,
    };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const show = (assignmentId: string) => act(async () => {
      root!.render(h(HostContext.Provider, { value: HOST }, h(N13Extensions, { assignmentId, ...props })));
    });
    return { host, read, show };
  }
  const click = (from: Element, label: string) =>
    act(async () => { [...from.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });
  const lists = (host: HTMLElement) => host.querySelectorAll("[data-testid='n13-extension']").length;
  const stale = (host: HTMLElement) => host.querySelector("[data-testid='n13-stale']");

  it("keeps the note and the list, says the view is not fresh, and reads again on request", async () => {
    const { host, show } = page([READY, DOWN, READY]);
    await show("a-1");
    const before = lists(host);
    expect(before).toBeGreaterThan(0);
    const row = host.querySelector("[data-testid='n13-request']")!;
    await click(row, t.review);
    await click(row, t.requests.approve);
    const reason = row.querySelector("select")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(reason, "technical");
      reason.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(row, t.requests.confirmApprove);

    const note = () => host.querySelector("[data-testid='n13-request-note']")?.textContent;
    expect(note()).toContain(t.requests.approved);
    expect(lists(host)).toBe(before);
    expect(stale(host)?.textContent).toContain(actionsHr.stale);

    await click(stale(host)!, actionsHr.reload);
    expect(stale(host)).toBeNull();
    expect(note()).toContain(t.requests.approved);
  });

  it("never keeps the list of another assignment", async () => {
    const { host, show } = page([READY, DOWN]);
    await show("a-1");
    await show("a-2");
    expect(lists(host)).toBe(0);
    expect(host.textContent).toContain(besideRetry(t.unavailable));
    expect(stale(host)).toBeNull();
  });
});
