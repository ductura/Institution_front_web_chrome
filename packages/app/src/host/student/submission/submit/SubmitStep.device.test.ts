// @vitest-environment jsdom
// OPORAVAK-SLANJA: the choice of the text to submit while the server takes no more of this device's changes, and the
// note when the device cannot be read. The editor passes `takeText`; step 4's page does not. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { ASSIGNMENT, CONFIRMED, gateServer } from "../summary/declaration-gate.fixture";
import { takeSubmitAsk } from "./ask-in-work";
import type { DeviceText } from "./local-hold";
import { submitText as t } from "./messages.hr";
import { fill } from "./model";
import SubmitStep, { type SubmitStepProps } from "./SubmitStep";
import type { Timing } from "./timing";

const push = vi.fn();
const submitWork = vi.fn();
const latest = vi.fn();
const device: { now: DeviceText; revision: number } = { now: { kind: "clear" }, revision: 2 };
const router = { push };
const hostContext = { base: "" };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../context", () => ({ useHost: () => hostContext }));
vi.mock("../../../../../../../src/client/online-status", () => ({ useOnline: () => true }));
vi.mock("../../../ProblemReportHelp", () => ({ default: () => h("button", { type: "button" }, "Prijavi problem") }));
vi.mock("./local-hold", () => ({ deviceHasNewer: async () => device.now.kind === "pending", deviceText: async () => device.now, sendLatestFromDevice: async () => latest() }));
vi.mock("../../../../../../../src/components/student/Submission", async (actual) => ({
  ...(await actual<object>()),
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision: device.revision, nodes: [{ type: "paragraph", children: [{ text: "Ogledni tekst rada.", marks: [] }] }] }),
}));
vi.mock("../../../../../../../src/client/submission", async (actual) => ({
  ...(await actual<object>()),
  submitWork: (...a: unknown[]) => submitWork(...a),
}));
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;


const d = t.device;
const MINE: DeviceText = { kind: "undelivered", words: 9 };
let root: Root | null = null;
beforeEach(() => {
  push.mockReset(); latest.mockReset(); submitWork.mockReset().mockResolvedValue({ kind: "nepoznato" });
  device.now = MINE; device.revision = 2;
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setTimeout(r, 0)); });
const heading = () => document.querySelector("dialog[open] h2")?.textContent;
const text = () => document.querySelector("dialog[open]")?.textContent ?? "";
const inDialog = (name: string) => [...document.querySelectorAll<HTMLButtonElement>("dialog[open] button")].find((b) => b.textContent?.startsWith(name));
const click = async (name: string, times = 1) => {
  const button = inDialog(name);
  expect(button, name).toBeDefined();
  await act(async () => { for (let i = 0; i < times; i++) button!.click(); });
  await settle();
};
const sent = () => submitWork.mock.calls.map(([input]) => input.revision);
/** The device's text goes over V2 and the server confirms it as `revision`. */
const taking = (revision = 3) => vi.fn(async () => {
  latest.mockImplementation(async () => { device.now = { kind: "clear" }; device.revision = revision; return { documentId: "izmisljeni-dokument-1", revision }; });
  return "done" as const;
});

async function open(props: Partial<SubmitStepProps> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root?.render(h(SubmitStep, { assignmentId: ASSIGNMENT, title: "Ogledni rad", stage: { kind: "open" }, dueAt: "2026-12-01T10:00:00.000Z", timing: { kind: "open" }, declarationGate: gateServer(() => CONFIRMED).read, ...props }));
  });
  await settle();
  await act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === t.submit && !b.closest("dialog"))?.click(); });
  await settle();
}

describe("Koji tekst predajete?", () => {
  it("names both texts and sends nothing by itself; Natrag closes it", async () => {
    await open();
    expect(heading()).toBe(d.title);
    expect(text()).toContain(fill(d.mineHelp, { n: 3, words: 9 }));
    expect(text()).toContain(fill(d.server, { n: 2 }) + fill(d.serverHelp, { words: 3 }));
    await click(t.back);
    expect(heading()).toBeUndefined();
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("the server's version is submitted only after the confirmation, once", async () => {
    const takeText = taking();
    await open({ takeText });
    await click(fill(d.server, { n: 2 }), 2);
    expect(heading()).toBe(t.dialogTitle);
    expect(submitWork).not.toHaveBeenCalled();
    await click(t.submit, 2);
    expect(sent()).toEqual([2]);
    expect(takeText).not.toHaveBeenCalled();
  });

  it("the text of this device is taken once over the version shown, and what the server confirmed is submitted", async () => {
    const takeText = taking();
    await open({ takeText });
    await click(d.mine, 2);
    expect(takeText).toHaveBeenCalledExactlyOnceWith(2);
    expect(heading()).toBe(t.dialogTitle);
    expect(submitWork).not.toHaveBeenCalled();
    await click(t.submit);
    expect(sent()).toEqual([3]);
  });

  it("a text that did not arrive leaves the choice open; the second try only waits for it", async () => {
    const takeText = vi.fn(async () => "done" as const);
    latest.mockResolvedValueOnce(null);
    await open({ takeText });
    await click(d.mine);
    expect(heading()).toBe(d.title);
    expect(document.querySelector('dialog [role="alert"]')?.textContent).toBe(fill(t.newer.notSent, { n: 2 }));
    latest.mockImplementation(async () => { device.now = { kind: "clear" }; device.revision = 3; return { documentId: "izmisljeni-dokument-1", revision: 3 }; });
    await click(d.mine);
    expect(takeText).toHaveBeenCalledTimes(1);
    expect(heading()).toBe(t.dialogTitle);
  });

  it.each([["read again", { kind: "undelivered", words: 10 }, 10], ["not readable just then", { kind: "unknown" }, 9]] as const)(
    "words written just before the choice (device %s): nothing is taken, the dialog says so, and the choice can be repeated", async (_name, held, words) => {
      const done = taking();
      const takeText = vi.fn<(revision: number) => Promise<"refused" | "done">>(async () => { device.now = held; return "refused"; });
      await open({ takeText });
      await click(d.mine);
      expect(heading()).toBe(d.title);
      expect(document.querySelector('dialog [role="alert"]')?.textContent).toBe(messagesHr.editor.conflictDialog.refused);
      expect(text()).toContain(fill(d.mineHelp, { n: 3, words }));
      expect(inDialog(d.mine)?.disabled).toBe(false);
      expect(latest).not.toHaveBeenCalled();
      takeText.mockImplementation(done);
      await click(d.mine);
      expect(takeText.mock.calls).toEqual([[2], [2]]);
      expect(heading()).toBe(t.dialogTitle);
      expect(submitWork).not.toHaveBeenCalled();
      await click(t.submit);
      expect(sent()).toEqual([3]);
    });

  it("a choice that was not applied gives the focus back to its button", async () => {
    // A browser drops the focus of a button that closes; jsdom does not.
    await open({ takeText: async () => { (document.activeElement as HTMLElement).blur(); return "refused"; } });
    inDialog(d.mine)!.focus();
    await click(d.mine);
    expect(document.activeElement).toBe(inDialog(d.mine));
  });

  it("a newer version refused for good while it was awaited: the choice of the text follows, not the same offer again", async () => {
    device.now = { kind: "pending" };
    latest.mockImplementation(async () => { device.now = MINE; return null; });
    await open();
    await click(t.submit);
    expect(heading()).toBe(t.newer.title);
    await click(t.newer.latest);
    expect(latest).toHaveBeenCalledTimes(1);
    expect(heading()).toBe(d.title);
    expect(inDialog(d.mine)?.disabled).toBe(false);
    expect(submitWork).not.toHaveBeenCalled();
    await click(fill(d.server, { n: 2 }));
    await click(t.submit);
    expect(sent()).toEqual([2]);
  });

  it("the text reached the server by itself during the choice: the dialog closes, nothing is taken twice or submitted", async () => {
    await open({ takeText: async () => { device.now = { kind: "clear" }; device.revision = 3; return "refused"; } });
    await click(d.mine);
    expect(heading()).toBeUndefined();
    expect(latest).not.toHaveBeenCalled();
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("a newer version from another device: nothing is replaced, the choice is about the new version", async () => {
    const takeText = vi.fn(async () => { device.revision = 5; return "refused" as const; });
    await open({ takeText });
    await click(d.mine);
    expect(heading()).toBe(d.title);
    expect(document.querySelector('dialog [role="alert"]')).not.toBeNull();
    expect(text()).toContain(fill(d.server, { n: 5 }));
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("another version than the one promised closes the dialog instead of asking for its submission", async () => {
    await open({ takeText: taking(4) });
    await click(d.mine);
    expect(heading()).toBeUndefined();
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("the deadline passed during the choice: a late submission is confirmed twice, a closed one is not offered", async () => {
    const dueAt = "2026-12-01T10:00:00.000Z";
    await open({ refreshTiming: async () => ({ kind: "late", dueAt }) });
    await click(fill(d.server, { n: 2 }));
    expect(inDialog(t.submit)?.getAttribute("aria-disabled")).toBe("true");
    act(() => root?.unmount());
    document.body.innerHTML = "";
    await open({ refreshTiming: async () => ({ kind: "forbidden", dueAt }) });
    await click(fill(d.server, { n: 2 }));
    expect(heading()).toBeUndefined();
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("a text refused after the dialog opened is asked about before anything is sent", async () => {
    device.now = { kind: "clear" };
    await open();
    device.now = MINE;
    await click(t.submit);
    expect(heading()).toBe(d.title);
    expect(submitWork).not.toHaveBeenCalled();
  });

  it("step 4's page never sends the text itself: it opens the work, which asks once", async () => {
    await open();
    await click(d.mine);
    expect(push).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(new RegExp(`/student/radni-prostor/${ASSIGNMENT}$`)));
    expect(submitWork).not.toHaveBeenCalled();
    expect(takeSubmitAsk(ASSIGNMENT)).toBe(true);
    expect(takeSubmitAsk(ASSIGNMENT)).toBe(false);
  });
});

describe("the device cannot be read", () => {
  it("names the version that goes; the submission stays possible", async () => {
    device.now = { kind: "unknown" };
    await open();
    expect(heading()).toBe(t.dialogTitle);
    expect(text()).toContain(fill(d.unknownTitle, { n: 2 }) + d.unknown);
    await click(fill(d.submitVersion, { n: 2 }));
    expect(sent()).toEqual([2]);
  });

  it("Otvori rad leads to the work; unknown only at sending is said first", async () => {
    device.now = { kind: "clear" };
    await open();
    expect(text()).not.toContain(d.unknown);
    device.now = { kind: "unknown" };
    await click(t.submit);
    expect(text()).toContain(d.unknown);
    expect(submitWork).not.toHaveBeenCalled();
    await click(d.openWork);
    expect(push).toHaveBeenCalledTimes(1);
  });
});
