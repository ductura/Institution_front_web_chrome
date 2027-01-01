// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { endSessions, observeSession } from "@/client/session-marks";
import { readMentorHelp, type HelpOutcome, type MentorHelp as Help } from "../mentor/help-port";
import { MentorHelp } from "./MentorHelp";
import { mentorHelpHr as t } from "./mentor-help-messages.hr";

vi.mock("../mentor/help-port", () => ({ readMentorHelp: vi.fn() }));
vi.mock("@/client/api", () => ({ createApi: vi.fn(() => { throw new Error("Unexpected transport"); }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const read = vi.mocked(readMentorHelp);
const host = document.createElement("div");
let root: Root;
const render = (documentId = "work") => act(() => root.render(h(MentorHelp, { assignmentId: "task", documentId })));
const button = () => host.querySelector("button")!;
const open = () => act(async () => {
  const panel = host.querySelector("details")!;
  panel.open = true;
  panel.dispatchEvent(new Event("toggle"));
});
const click = () => act(async () => { button().click(); });
const logout = () => act(() => {
  endSessions(localStorage, ["demo"]);
  window.dispatchEvent(new Event("storage"));
});
const preview = (send: () => Promise<HelpOutcome>, name = "Iva Ogledna", recipientId = "mentor"): Help => ({
  kind: "ready", recipientId, name, message: t.question, send,
});

beforeEach(() => {
  document.body.append(host);
  observeSession(localStorage, "demo", 1);
  root = createRoot(host);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  read.mockReset();
});

describe("requesting help from a named mentor", () => {
  it("names being stuck, and shows nothing to the mentor until the student sends after the preview (R-38)", async () => {
    const send = vi.fn<() => Promise<HelpOutcome>>().mockResolvedValue("sent");
    read.mockResolvedValue(preview(send));
    expect(host.querySelector("summary")!.textContent).toContain("Zapelo je?");
    await open();
    expect(host.textContent).toContain("Zapelo mi je u radu.");
    expect(send).not.toHaveBeenCalled();
    await click();
    expect(send).toHaveBeenCalledOnce();
  });

  it("shows the recipient and fixed question on demand, then retries only the same unconfirmed request", async () => {
    const send = vi.fn<() => Promise<HelpOutcome>>().mockResolvedValueOnce("unknown").mockResolvedValueOnce("sent");
    read.mockResolvedValue(preview(send));
    expect(read).not.toHaveBeenCalled();
    await open();
    expect(read).toHaveBeenCalledWith(expect.any(Function), "task", "work", t.question);
    const description = document.getElementById(button().getAttribute("aria-describedby")!);
    expect(description?.textContent).toContain("Iva Ogledna");
    expect(description?.textContent).toContain(t.question);
    expect(host.querySelector("textarea,input")).toBeNull();
    expect(send).not.toHaveBeenCalled();
    const first = button();
    await act(async () => { first.click(); first.click(); });
    expect(send).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain(t.unknown);
    expect(button().textContent).toBe(t.retry);
    await open();
    await click();
    expect(send).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain(t.sent);
    expect(button()).toBeNull();
  });

  it.each(["changed", "expired"] as const)("retains the warning and checks again after an unconfirmed request becomes %s", async outcome => {
    const first = vi.fn<() => Promise<HelpOutcome>>().mockResolvedValueOnce("unknown").mockResolvedValueOnce(outcome);
    const next = vi.fn<() => Promise<HelpOutcome>>().mockResolvedValue("sent");
    read.mockResolvedValueOnce(preview(first))
      .mockResolvedValueOnce(preview(next, "Iva Novi Potpis"))
      .mockResolvedValueOnce(preview(next, "Ana Ogledna", "other"));
    await open();
    await click();
    await click();
    expect(host.textContent).toContain(t[outcome]);
    expect(button().textContent).toBe(t.preview);
    await click();
    expect(host.textContent).toContain(t.previous);
    expect(host.textContent).toContain(t.blocked);
    expect(button().textContent).toBe(t.preview);
    await click();
    expect(host.textContent).toContain("Ana Ogledna");
    expect(host.textContent).toContain(t.previous);
    expect(next).not.toHaveBeenCalled();
    expect(first).toHaveBeenCalledTimes(2);
    expect(button().textContent).toBe(t.send);
    await click();
    expect(next).toHaveBeenCalledOnce();
    expect(host.textContent).toContain(t.sent);
    expect(host.textContent).toContain(t.previous);
  });

  it("requires another preview and a separate send after the recipient changes", async () => {
    const next = vi.fn<() => Promise<HelpOutcome>>().mockResolvedValue("sent");
    read.mockResolvedValueOnce(preview(async () => "changed")).mockResolvedValueOnce(preview(next, "Ana Ogledna"));
    await open();
    await click();
    expect(host.textContent).toContain(t.changed);
    expect(host.textContent).not.toContain("Iva Ogledna");
    expect(button().textContent).toBe(t.preview);
    await click();
    expect(host.textContent).toContain("Ana Ogledna");
    expect(next).not.toHaveBeenCalled();
    await click();
    expect(next).toHaveBeenCalledOnce();
  });

  it.each(["none", "unavailable", "signedOut"] as const)("offers no send for %s", async kind => {
    read.mockResolvedValue({ kind });
    await open();
    expect(host.textContent).toContain(t[kind]);
    expect(host.textContent).not.toContain(t.send);
    expect(host.textContent).not.toContain(t.question);
  });

  it("discards a preview that arrives after sign-out", async () => {
    let resolve!: (value: Help) => void;
    read.mockReturnValue(new Promise<Help>(done => { resolve = done; }));
    await open();
    logout();
    await act(async () => resolve(preview(async () => "sent")));
    expect(host.textContent).toContain(t.signedOut);
    expect(host.textContent).not.toContain("Iva Ogledna");
    expect(button()).toBeNull();
  });

  it.each(["work", "logout"])("blocks a pending recheck and discards late results after a change of %s", async change => {
    let resolve!: (outcome: HelpOutcome) => void;
    const pending = new Promise<HelpOutcome>(done => { resolve = done; });
    read.mockResolvedValue(preview(() => pending));
    await open();
    const call = read.mock.calls[0]![0];
    await click();
    expect(button().getAttribute("aria-disabled")).toBe("true");
    if (change === "work") render("other"); else logout();
    expect(host.textContent).not.toContain("Iva Ogledna");
    expect(() => call("mentorship.student-mentorships.get", { params: undefined, query: undefined, body: undefined })).toThrow("Inactive work");
    await act(async () => resolve("sent"));
    expect(host.textContent).not.toContain(t.sent);
    expect(button()).toBeNull();
  });
});
