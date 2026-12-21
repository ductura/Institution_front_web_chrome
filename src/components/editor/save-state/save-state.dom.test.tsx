// @vitest-environment jsdom
// ED-OGL-6 §12: the sample's "Spremanje" dialog for our save levels. Invented assignment, no real work.
import { act, createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { offerWorkHistory, WORK_HISTORY_EVENT } from "../commands/work-history-event";
import { mentorView, setMentorView, useSubmittedMentorPreview, watchMentorView } from "../experience/mentor-view";
import { offerPrintPreview, PRINT_PREVIEW_EVENT } from "../print-export/print-event";
import WorkspaceTopBar, { TopBarCenterSlot, WorkspaceTopBarView } from "../WorkspaceTopBar";
import { ConflictDialog } from "../ConflictDialog";
import { SaveChipMirror } from "../save-chip";
import { SaveStateDialog } from "./SaveStateDialog";
import { CONFLICT_DIALOG_EVENT, requestConflictDialog, SaveStateMirror } from "./save-state-store";
import { saveStateBox, saveStateHr, saveStateRows } from "./save-state-view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const proto = HTMLDialogElement.prototype as { showModal?: () => void; close?: () => void };
proto.showModal = function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
proto.close = function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const LEVELS = ["server", "device", "offline", "error", "conflict"] as const;

describe("saveStateBox", () => {
  it("has a box for every level and for a blocked tab, none without a document", () => {
    for (const level of LEVELS) expect(saveStateBox(level, false)).toBe(saveStateHr.levels[level]);
    expect(saveStateBox("server", true)).toBe(saveStateHr.blocked);
    expect(saveStateBox(null, true)).toBe(saveStateHr.blocked);
    expect(saveStateBox(null, false)).toBeNull();
  });

  it("claims the server only on the server level, and keeps the house rules in every text", () => {
    for (const level of LEVELS) {
      const { title, body } = saveStateHr.levels[level];
      if (level !== "server") expect(title).not.toContain("poslužitelju");
      for (const text of [title, body]) {
        expect(text).not.toContain("·");
        expect(text).not.toContain("ostaje u ovoj kartici");
      }
    }
  });

  it("keeps the sample's row order and drops rows without a target", () => {
    expect(saveStateRows({ history: true, export: true, visibility: true })).toEqual(["history", "export", "visibility"]);
    expect(saveStateRows({ history: false, export: true, visibility: false })).toEqual(["export"]);
  });
});

describe("SaveStateDialog", () => {
  let host: HTMLDivElement;
  let root: Root;
  const takeBack: (() => void)[] = [];
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => {
    act(() => root.unmount());
    takeBack.splice(0).forEach((f) => f());
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  const open = (onClose = () => {}) => act(() => root.render(h(SaveStateDialog, { shown: { level: "device", blocked: false }, onClose })));
  const entries = () => [...document.querySelectorAll<HTMLButtonElement>("dialog button")].filter((b) => b.querySelector("b"));

  it("shows the sample's infoBox and no row whose target is missing; opening sends nothing", () => {
    const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(() => Promise.reject(new Error("no network in tests")));
    open();
    const dialog = document.querySelector("dialog")!;
    expect(dialog.textContent).toContain(saveStateHr.title);
    expect(dialog.querySelector("div > b")?.textContent).toBe(saveStateHr.levels.device.title);
    expect(dialog.textContent).toContain(saveStateHr.levels.device.body);
    expect(entries()).toHaveLength(0);
    expect(fetched).not.toHaveBeenCalled();
  });

  it("does not offer a teacher preview through a draft comments button", () => {
    const sw = document.createElement("button");
    sw.dataset.mentorSwitch = "";
    document.body.append(sw);
    open();
    expect(entries()).toHaveLength(0);
  });

  it("offers Povijest rada, Izvoz rada and Što vidi mentor? while each has a target, and each leads there", () => {
    takeBack.push(offerWorkHistory(), offerPrintPreview());
    // ED-MENTOR-POGLED: "Što vidi mentor?" leads to the top bar's Mentor switch on this page (no separate route).
    const shell = document.createElement("div");
    const sw = document.createElement("button");
    sw.dataset.mentorSwitch = "";
    sw.setAttribute("aria-pressed", "false");
    shell.append(sw);
    document.body.append(shell);
    setMentorView(false);
    const linked = vi.fn();
    const history = vi.fn((e: Event) => e.preventDefault());
    const printed = vi.fn((e: Event) => e.preventDefault());
    document.addEventListener(WORK_HISTORY_EVENT, history);
    document.addEventListener(PRINT_PREVIEW_EVENT, printed);
    const onClose = vi.fn();
    function SubmittedDialog() {
      useSubmittedMentorPreview("00000000-0000-4000-8000-000000000033", 1);
      return h(SaveStateDialog, { shown: { level: "device", blocked: false }, onClose });
    }
    act(() => root.render(h(SubmittedDialog)));
    const stop = watchMentorView(linked);
    expect(entries().map((b) => b.querySelector("b")?.textContent)).toEqual(["Povijest rada", "Izvoz rada", "Što vidi mentor?"]);
    act(() => entries()[0].click());
    act(() => entries()[1].click());
    act(() => entries()[2].click());
    expect([history.mock.calls.length, printed.mock.calls.length, linked.mock.calls.length, onClose.mock.calls.length]).toEqual([1, 1, 1, 3]);
    expect(mentorView()).toBe(true);
    stop();
    setMentorView(false);
    shell.remove();
    document.removeEventListener(WORK_HISTORY_EVENT, history);
    document.removeEventListener(PRINT_PREVIEW_EVENT, printed);
  });
});

describe("the top bar's save chip", () => {
  const view = (onSaveState?: () => void) => renderToStaticMarkup(h(TopBarCenterSlot.Provider, { value: h("span") }, h(WorkspaceTopBarView, {
    assignmentId: "00000000-0000-4000-8000-000000000612", title: "Ogledni rad", online: true, theme: "light", onTheme: () => {},
    saved: { text: "Spremljeno na uređaju", dot: "local" }, onSaveState,
  })));

  it("is a button opening Spremanje only beside a live status bar", () => {
    expect(view(() => {})).toMatch(/<button type="button" class="[^"]*" data-save="local"[^>]*aria-haspopup="dialog"/);
    expect(view()).not.toContain('aria-haspopup="dialog"');
  });

  it("names the action and the state in the button's accessible name; the display chip keeps the state only", () => {
    expect(view(() => {})).toContain('aria-label="Stanje spremanja: Spremljeno na uređaju"');
    expect(view()).not.toContain("Stanje spremanja");
    expect(view()).toContain('aria-label="Spremljeno na uređaju"');
  });

  it("leads to the conflict dialog only when one is on the page", () => {
    expect(requestConflictDialog()).toBe(false);
    const taken = (e: Event) => e.preventDefault();
    document.addEventListener(CONFLICT_DIALOG_EVENT, taken);
    expect(requestConflictDialog()).toBe(true);
    document.removeEventListener(CONFLICT_DIALOG_EVENT, taken);
  });
});

describe("the conflict row through the real dialog", () => {
  it("the save chip on a conflict opens ConflictDialog through its listener, not Spremanje, and writes nothing", async () => {
    const resolve = vi.fn();
    const serverVersion = vi.fn(() => new Promise<never>(() => {}));
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(h(TopBarCenterSlot.Provider, { value: h("span") },
        h(SaveChipMirror, { text: "Izmjene iz druge kartice", dot: "local" }),
        h(SaveStateMirror, { level: "conflict", blocked: false }),
        h(WorkspaceTopBar, { assignmentId: "00000000-0000-4000-8000-000000000612", title: "Ogledni rad" }),
        h(ConflictDialog, { offer: { serverVersion, local: () => null, resolve } })));
    });
    const chip = [...host.querySelectorAll<HTMLButtonElement>("button[aria-haspopup=dialog]")].find((b) => b.getAttribute("aria-label")?.startsWith(saveStateHr.open));
    expect(chip).toBeDefined();
    expect(document.querySelector("dialog")).toBeNull();
    await act(async () => { chip!.click(); });
    const opened = [...document.querySelectorAll("dialog")];
    expect(opened).toHaveLength(1);
    expect(opened[0]!.textContent).toContain(saveStateHr.levels.conflict.title);
    expect(opened[0]!.querySelector("h2")?.textContent).not.toBe(saveStateHr.title);
    expect(serverVersion).toHaveBeenCalledTimes(1);
    expect(resolve).not.toHaveBeenCalled();
    act(() => root.unmount());
    host.remove();
  });
});