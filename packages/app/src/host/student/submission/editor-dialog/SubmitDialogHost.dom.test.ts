// @vitest-environment jsdom
// When the submission dialog does not arrive from the network, the student stays in the work and is told.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { requestSubmitDialog } from "../../../../../../../src/components/editor/commands/submit-dialog-event";
import { SubmitDialogHost, submitNotLoaded } from "./SubmitDialogHost";

vi.mock("./SubmitDialog", () => { throw new Error("offline"); });
vi.mock("../submit/timing-for", () => ({ timingForWork: () => Promise.resolve({ kind: "unavailable" }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("SubmitDialogHost without its code", () => {
  it("says so where the student is, and says it again on the next ask", async () => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
    const root = createRoot(document.body.appendChild(document.createElement("main")));
    act(() => root.render(h(SubmitDialogHost, { assignmentId: "a1", title: "Ogledni zadatak", workState: "DRAFT", dueAt: "2027-06-01T00:00:00Z", extendedDueAt: null })));
    const before = window.location.href;
    for (let ask = 0; ask < 2; ask += 1) {
      await act(async () => { expect(requestSubmitDialog()).toBe(true); });
      await vi.waitFor(() => expect(document.body.textContent).toContain(submitNotLoaded));
      expect(window.location.href).toBe(before);
      act(() => { document.querySelector<HTMLButtonElement>("dialog button:last-of-type")?.click(); });
      await vi.waitFor(() => expect(document.body.textContent).not.toContain(submitNotLoaded));
    }
    act(() => root.unmount());
  });
});
