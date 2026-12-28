// @vitest-environment jsdom
// "Povijest rada" over the student's open text: an opened version shows what restoring it changes and is restored from its bar;
// the labels of a restore outlive the list and the window (INT-21); imports stand under the copies.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { FAKE_IMPORTS, fakeDocumentHistoryPort } from "../../shared/document-history/fake-port";
import { announceImportConfirmed } from "../../shared/document-history/import-confirmed-event";
import { documentHistoryMessages } from "../../shared/document-history/messages.hr";
import type { DocumentHistoryPort } from "../../shared/document-history/model";
import { restoreMessages as text } from "../../student/document-history/restore/messages.hr";
import type { RestoreOutcome, RestorePort } from "../../student/document-history/restore/model";
import { FAKE_VERSIONS, fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import type { TimeMachinePort } from "../../student/time-machine/model";
import { workHistoryHr as t } from "./messages.hr";
import { WorkHistoryHost } from "./WorkHistoryHost";

const page = vi.hoisted(() => ({ submitted: false, port: null as unknown }));
// The open text: one paragraph more than every version of the fake port has.
vi.mock("@/components/editor/LocalDocument", async (original) => {
  // The blocks of the fake port's versions, by their ids.
  const block = (type: string, n: number, value: string) => ({ type, attrs: { nodeId: `cccccccc-cccc-4ccc-8ccc-00000000000${n}`, ...(type === "heading" ? { level: 1 } : {}) }, content: [{ type: "text", text: value }] });
  const editor = {
    isDestroyed: false, isEditable: true, on: () => undefined, off: () => undefined, state: { doc: { forEach: () => undefined } },
    getJSON: () => ({ type: "doc", content: [block("heading", 1, "Uvod"), block("paragraph", 3, "Zadnja napisana misao bez para.")] }),
  };
  return { ...(await original<Record<string, unknown>>()), useLocalEditorIfAny: () => editor, useLocalSubmittedIfAny: () => page.submitted };
});
vi.mock("./ManualCopyKey", () => ({ ManualCopyKey: () => null }));
vi.mock("../../student/document-history/restore/restore-editor", () => { const editor = {}; return { useRestoreEditor: () => editor }; });
vi.mock("../../student/document-history/restore/client-port", () => ({ clientRestorePort: () => page.port }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };
let online = true;
Object.defineProperty(navigator, "onLine", { configurable: true, get: () => online });

const roots: Root[] = [];
beforeEach(() => { page.submitted = false; page.port = { restore: async () => ({ kind: "saved" }) } satisfies RestorePort; });
afterEach(() => {
  unmount();
  online = true;
});

const client = (async () => ({ ok: true, body: { versions: [], nextBeforeRevision: null } })) as unknown as ComparisonApi;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const button = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
const row = (revision: number) => [...document.querySelectorAll<HTMLButtonElement>("[data-work-history] li button")]
  .find((b) => b.textContent!.startsWith(revision === 2 ? "Predaja 1" : `Verzija ${revision}`))!;
const press = async (target: HTMLButtonElement) => { await act(async () => { target.click(); }); await settle(); };
/** The marked words of one kind, as they stand on the sheet. */
const marked = (tag: "ins" | "del") => [...document.querySelectorAll(`[role=document] ${tag}`)].map((m) => m.textContent).join(" ");
const unmount = () => { act(() => { roots.splice(0).forEach((root) => root.unmount()); }); document.body.replaceChildren(); };
const labels = () => [...document.querySelectorAll("li[data-restored-from]")].map((li) => [li.getAttribute("data-confirmed"), li.textContent]);
const said = () => document.querySelector("[data-work-history] > [role=status]")?.textContent;

type Options = { port?: TimeMachinePort; importsPort?: DocumentHistoryPort };
async function open({ port = fakeTimeMachinePort(), importsPort = { read: async () => ({ kind: "ready", imports: [] }) } }: Options = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const render = (documentId: string) => act(async () => { root.render(createElement(WorkHistoryHost, { documentId, replayHref: "/r", port, client, importsPort })); });
  await render("rad-1");
  await ask();
  return { render };
}
const ask = async () => { await act(async () => { requestWorkHistory(); }); await act(async () => { await vi.dynamicImportSettled(); }); await settle(); };
const restore = async (revision: number) => { await press(row(revision)); await press(button(text.action)); };

/** A port whose answer the test gives when it chooses, so a restore can stay "running". */
function slowPort() {
  let finish: (outcome: RestoreOutcome) => void = () => undefined;
  const call = vi.fn<RestorePort["restore"]>(() => new Promise<RestoreOutcome>((resolve) => { finish = resolve; }));
  page.port = { restore: call };
  return { restore: call, finish: async (outcome: RestoreOutcome) => { await act(async () => { finish(outcome); }); await settle(); } };
}
type Receipt = "confirmed" | "signedOut" | "waiting" | "refused";
/** A port whose restore answers `outcome` and whose receipts the test settles one by one. */
function controlledPort(outcome: RestoreOutcome) {
  const asks: ((answer: Receipt) => void)[] = [];
  page.port = { restore: async () => outcome, receipt: () => new Promise<Receipt>((resolve) => { asks.push(resolve); }) } satisfies RestorePort;
  return asks;
}

describe("an opened version", () => {
  it("has the version's name and date, the change in the restore's direction, one sentence and the two answers", async () => {
    await open();
    await press(row(1));
    expect(document.querySelector("dialog h2")?.textContent).toBe(t.versionTitle("Verzija 1", t.day(FAKE_VERSIONS[2]!.savedMinute)));
    const view = document.querySelector("[data-current-comparison='1']")!;
    // The text now is what the restore takes out; the version's text is what it brings back.
    expect(marked("del")).toBe("Zadnja napisana misao bez para.");
    expect(marked("ins")).toBe("Ogledni odlomak verzije 1.");
    expect(view.querySelector("[data-diff-legend]")?.textContent).toBe("Dodano 1 odlomakUklonjeno 1 odlomak");
    const whole = document.querySelector("dialog")!.textContent!;
    expect(whole.split(text.note)).toHaveLength(2);
    expect(whole.match(/ništa se ne briše/gu)).toHaveLength(1);
    expect(button(text.action).disabled).toBe(false);
    expect(document.querySelector("[role=alertdialog], select")).toBeNull();
    await press(button(text.cancel));
    expect(document.querySelector("dialog h2")?.textContent).toBe(t.title);
  });

  it("is not restored when it is the newest one, nor once the work is submitted", async () => {
    await open();
    await press(row(3));
    expect(button(text.action)).toBeUndefined();
    unmount();
    page.submitted = true;
    await open();
    await press(row(1));
    expect(button(text.action)).toBeUndefined();
    // Without a restore the change is told from the version to the text now.
    expect(marked("ins")).toBe("Zadnja napisana misao bez para.");
  });

  it("offers the restore from the version's text too, and goes back to the changes from there", async () => {
    await open();
    await press(row(1));
    await press(button(t.showText));
    expect(document.querySelector("[data-version-text='1']")?.textContent).toContain("Ogledni odlomak verzije 1.");
    expect(button(text.action).disabled).toBe(false);
    await press(button(t.showChanges));
    expect(document.querySelector("[data-current-comparison='1']")).not.toBeNull();
  });

  it("says so when the change cannot be shown, and the restore stays possible", async () => {
    await open({ port: { ...fakeTimeMachinePort(), version: async () => ({ kind: "unavailable" }) } });
    await press(row(2));
    expect(document.querySelector("[role=alert]")?.textContent).toBe(text.diffUnavailable);
    expect(button(text.action).disabled).toBe(false);
  });

  it("without a network cannot be restored and the port is not asked; it can again with the network", async () => {
    const call = vi.fn<RestorePort["restore"]>(async () => ({ kind: "saved" }));
    page.port = { restore: call };
    online = false;
    await open();
    await press(row(1));
    expect(document.querySelector("dialog")!.textContent).toContain(text.offline);
    expect(button(text.action).disabled).toBe(true);
    await press(button(text.action));
    expect(call).not.toHaveBeenCalled();
    online = true;
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(document.querySelector("dialog")!.textContent).not.toContain(text.offline);
    await press(button(text.action));
    expect(call).toHaveBeenCalledWith("rad-1", 1, 3);
  });
});

describe("one restore at a time (PIL-D7-OBNOVA)", () => {
  it("a second click before the next render never reaches the port", async () => {
    const { restore: call, finish } = slowPort();
    const port = fakeTimeMachinePort();
    const versions = vi.spyOn(port, "versions");
    await open({ port });
    await press(row(1));
    const confirm = button(text.action);
    // Both clicks run in one act: the second sees the render before `busy` was set, so only the ref stops it.
    await act(async () => { confirm.click(); confirm.click(); });
    expect(call).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledWith("rad-1", 1, 3);
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector("dialog")!.textContent).toContain(text.restoring);
    // Leaving the window open on another version does not free the button either.
    await press(button(t.back));
    await press(row(2));
    await press(button(text.action));
    expect(call).toHaveBeenCalledTimes(1);
    await press(button(t.back));
    await finish({ kind: "saved" });
    expect(said()).toBe(text.done(1));
    expect(labels()).toEqual([["true", text.restoredVersion(1)]]);
    expect(versions).toHaveBeenCalledTimes(2);
  });

  it("a restore that failed can be tried again from the same button, once at a time", async () => {
    const { restore: call, finish } = slowPort();
    await open();
    await restore(2);
    await finish({ kind: "unavailable" });
    expect(document.querySelector("[role=alert]")?.textContent).toBe(text.refusal.unavailable);
    const retry = button(text.retry);
    await act(async () => { retry.click(); retry.click(); });
    expect(call).toHaveBeenCalledTimes(2);
    expect(document.querySelector("[role=alert]")).toBeNull();
    await finish({ kind: "pending" });
    expect(labels()).toEqual([["false", text.restoredPending(2)]]);
  });

  it("an answer that comes after the version was left stands on the list, by the version's name; one read in the view does not follow", async () => {
    const { finish } = slowPort();
    await open();
    await restore(1);
    // A restore already sent is not called off by leaving, so nothing on the bar says "Odustani" meanwhile.
    expect(button(text.cancel)).toBeUndefined();
    await press(button(t.back));
    expect(document.querySelector("dialog [role=alert]")).toBeNull();
    await finish({ kind: "unavailable" });
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe(text.notRestored("Verzija 1", text.refusal.unavailable));
    await press(row(1));
    await press(button(text.cancel));
    expect(document.querySelector("dialog [role=alert]")).toBeNull();
    await restore(1);
    await finish({ kind: "unavailable" });
    await press(button(text.cancel));
    expect(document.querySelector("dialog [role=alert]")).toBeNull();
  });

  it("an answer that comes while another version is open is not lost: it stands on the list, by the name of its own version", async () => {
    const { finish } = slowPort();
    await open();
    await restore(1);
    await press(button(t.back));
    await press(row(2));
    await finish({ kind: "unavailable" });
    // The open version was not refused, so its bar does not say that it was.
    expect(document.querySelector("dialog")!.textContent).not.toContain(text.refusal.unavailable);
    await press(button(text.cancel));
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe(text.notRestored("Verzija 1", text.refusal.unavailable));
  });

  it("a stale answer reads the list again and the next try starts from the new head", async () => {
    const call = vi.fn<RestorePort["restore"]>().mockResolvedValueOnce({ kind: "stale", currentRevision: 4 }).mockResolvedValue({ kind: "saved" });
    page.port = { restore: call };
    let list = FAKE_VERSIONS;
    await open({ port: { ...fakeTimeMachinePort(), versions: async () => ({ kind: "ready", versions: list }) } });
    await press(row(1));
    list = [{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-21T09:15:00.000Z" }, ...FAKE_VERSIONS];
    await press(button(text.action));
    expect(document.querySelector("[role=alert]")?.textContent).toBe(text.refusal.stale);
    await press(button(text.action));
    expect(call.mock.calls).toEqual([["rad-1", 1, 3], ["rad-1", 1, 4]]);
  });

  it.each(["unchanged", "signedOut"] as const)("explains %s without claiming that a new revision or label was made", async (kind) => {
    page.port = { restore: async () => ({ kind }) };
    const port = fakeTimeMachinePort();
    const versions = vi.spyOn(port, "versions");
    await open({ port });
    await restore(1);
    expect(document.querySelector(`dialog [role=${kind === "unchanged" ? "status" : "alert"}]`)?.textContent).toBe(text.refusal[kind]);
    expect(document.body.textContent).not.toContain(text.done(1));
    expect(versions).toHaveBeenCalledTimes(1);
    // The answer belongs to this version's view only.
    await press(button(text.cancel));
    expect(labels()).toEqual([]);
    await press(row(1));
    expect(document.querySelector("dialog")!.textContent).not.toContain(text.refusal[kind]);
  });
});

describe("restore labels (INT-21)", () => {
  it("keeps the label when the list cannot be read again, and drops it with another work", async () => {
    let reads = 0;
    const { render } = await open({ port: { ...fakeTimeMachinePort(), versions: async () => (reads++ === 0 ? { kind: "ready", versions: FAKE_VERSIONS } : { kind: "unavailable" }) } });
    await restore(1);
    expect(reads).toBe(2);
    expect(row(1)).toBeUndefined();
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.failed);
    expect(labels()).toEqual([["true", text.restoredVersion(1)]]);
    await render("rad-2");
    expect(labels()).toEqual([]);
  });

  it("turns only that restore's label confirmed when its receipt comes, also while the window is closed", async () => {
    const asks = controlledPort({ kind: "pending" });
    await open();
    await restore(1);
    expect(said()).toBe(text.pending);
    await restore(2);
    expect(asks).toHaveLength(2);
    expect(labels()).toEqual([["false", text.restoredPending(1)], ["false", text.restoredPending(2)]]);
    await press(document.querySelector<HTMLButtonElement>("dialog header button")!);
    expect(document.querySelector("dialog")).toBeNull();
    await act(async () => { asks[0]!("confirmed"); });
    await act(async () => { asks[1]!("waiting"); });
    await ask();
    expect(labels()).toEqual([["true", text.restoredVersion(1)], ["false", text.restoredPending(2)]]);
    expect(said()).toBe(text.confirmedLater(1));
    // "waiting" asks again; the second label stays pending meanwhile.
    expect(asks).toHaveLength(3);
  });

  it("keeps the label waiting on 'waiting' and on a sign-out", async () => {
    const asks = controlledPort({ kind: "pending" });
    await open();
    await restore(1);
    await act(async () => { asks[0]!("waiting"); });
    expect(asks).toHaveLength(2);
    expect(labels()).toEqual([["false", text.restoredPending(1)]]);
    await act(async () => { asks[1]!("signedOut"); });
    expect(asks).toHaveLength(2);
    expect(labels()).toEqual([["false", text.restoredPending(1)]]);
  });

  it("RESTORE-ODBIJENO-PORUKA-WEB: a label the server will never take stops waiting and says so; the other stays pending", async () => {
    const asks = controlledPort({ kind: "pending" });
    await open();
    await restore(1);
    await restore(2);
    await act(async () => { asks[0]!("refused"); });
    expect(labels()).toEqual([["false", text.restoredRefused(1)], ["false", text.restoredPending(2)]]);
    expect(document.querySelector("li[data-restored-from='1']")?.getAttribute("data-refused")).toBe("true");
    expect(said()).toBe(text.refused);
    // Nothing more is asked for the refused label: only the second restore's receipt is still open.
    expect(asks).toHaveLength(2);
    await act(async () => { asks[1]!("confirmed"); });
    expect(labels()).toEqual([["false", text.restoredRefused(1)], ["true", text.restoredVersion(2)]]);
  });

  it("confirms each pending restore only through the receipt returned for that operation", async () => {
    const asks = new Map<number, (answer: Receipt) => void>();
    const fallback = vi.fn(async (): Promise<Receipt> => "confirmed");
    page.port = {
      restore: async (_id, from) => ({ kind: "pending", receipt: () => new Promise<Receipt>((resolve) => { asks.set(from, resolve); }) }),
      receipt: fallback,
    } satisfies RestorePort;
    await open();
    await restore(1);
    await restore(2);
    await act(async () => { asks.get(2)!("confirmed"); });
    expect(labels()).toEqual([["false", text.restoredPending(1)], ["true", text.restoredVersion(2)]]);
    expect(fallback).not.toHaveBeenCalled();
    await act(async () => { asks.get(1)!("confirmed"); });
    expect(labels()).toEqual([["true", text.restoredVersion(1)], ["true", text.restoredVersion(2)]]);
  });
});

describe("what else belongs to the history", () => {
  it("reads the versions and the imports only once the window is asked for", async () => {
    const port = fakeTimeMachinePort();
    const versions = vi.spyOn(port, "versions");
    const read = vi.fn(async () => ({ kind: "ready" as const, imports: FAKE_IMPORTS }));
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    roots.push(root);
    await act(async () => { root.render(createElement(WorkHistoryHost, { documentId: "rad-1", replayHref: "/r", port, client, importsPort: { read } })); });
    await settle();
    expect(versions).not.toHaveBeenCalled();
    expect(read).not.toHaveBeenCalled();
    await ask();
    expect(versions).toHaveBeenCalledWith("rad-1");
    expect(read).toHaveBeenCalledWith("rad-1");
  });

  it("F4-PM2-R14: shows the imports of the work and reads them again after a confirmed import of this work only", async () => {
    const read = vi.fn(async () => ({ kind: "ready" as const, imports: FAKE_IMPORTS }));
    await open({ importsPort: { read } });
    expect(document.querySelector(`section[aria-label="${documentHistoryMessages.importsTitle}"]`)).not.toBeNull();
    const imports = [...document.querySelectorAll<HTMLElement>("[data-import]")];
    expect(imports.map((row) => row.textContent)).toEqual(["primjer-izvor.pdfPDF, 12. 11. 2026. 15:05", "primjer-seminar.docxWord, 10. 11. 2026. 10:30"]);
    // A file that says nothing more has nothing to open.
    expect(imports[0]!.querySelector("button")).toBeNull();
    await press(imports[1]!.querySelector("button")!);
    expect(imports[1]!.querySelector("button")!.getAttribute("aria-expanded")).toBe("true");
    expect(imports[1]!.textContent).toContain(`${documentHistoryMessages.creator}: Ogledna Osoba`);
    expect(read.mock.calls).toEqual([["rad-1"]]);
    await act(async () => { announceImportConfirmed("rad-2"); });
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => { announceImportConfirmed("rad-1"); });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("says nothing about imports when there are none, and offers another try when they cannot be read", async () => {
    await open();
    expect(document.body.textContent).not.toContain(documentHistoryMessages.importsTitle);
    const read = vi.fn<DocumentHistoryPort["read"]>().mockResolvedValueOnce({ kind: "unavailable" }).mockImplementation(fakeDocumentHistoryPort().read);
    unmount();
    await open({ importsPort: { read } });
    expect(document.querySelector("[role=alert]")?.textContent).toBe(documentHistoryMessages.unavailable);
    await press(button(documentHistoryMessages.retry));
    expect(document.querySelectorAll("[data-import]").length).toBeGreaterThan(0);
  });
});
