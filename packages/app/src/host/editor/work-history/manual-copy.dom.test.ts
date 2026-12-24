// @vitest-environment jsdom
// ED-OGL-20-RUCNA-KOPIJA: Ctrl+S keeps "Ručna kopija" as a named point of the work's history. The server's answer
// is a fake; the copy is said to be saved only when the server kept it, and never before the tab's changes are confirmed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { isManualCopyKey, listenManualCopyKey, manualCopyNote, saveManualCopy, type ManualCopyDeps } from "./manual-copy";

const ID = "izmisljeni-dokument-1";

function deps(over: Partial<ManualCopyDeps> = {}) {
  const save = vi.fn(async (): Promise<CheckpointResult> => ({ kind: "saved", revision: 7 }));
  const say = vi.fn();
  return { save, say, all: { documentId: ID, may: () => true, unconfirmed: () => false, save, say, pollMs: 1, waitMs: 50, ...over } as ManualCopyDeps };
}

function press(init: KeyboardEventInit, target: EventTarget = document) {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 5));

afterEach(() => { document.body.innerHTML = ""; });

describe("the manual copy key", () => {
  it("is Ctrl+S or Cmd+S, with or without Shift, never with Alt (AltGr) or while composing", () => {
    const key = (over: Partial<KeyboardEvent>) => isManualCopyKey({ ctrlKey: false, metaKey: false, altKey: false, isComposing: false, key: "s", ...over });
    expect(key({ ctrlKey: true })).toBe(true);
    expect(key({ metaKey: true })).toBe(true);
    expect(key({ ctrlKey: true, key: "S" })).toBe(true);
    expect(key({})).toBe(false);
    expect(key({ ctrlKey: true, altKey: true })).toBe(false);
    expect(key({ ctrlKey: true, isComposing: true })).toBe(false);
    expect(key({ ctrlKey: true, key: "d" })).toBe(false);
  });
});

describe("saveManualCopy", () => {
  // The wait has a deadline on the clock, so the clock is the test's own: a stall of a busy machine must not use it up.
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("names the newest saved text 'Ručna kopija'", async () => {
    const { save, all } = deps();
    await expect(saveManualCopy(all)).resolves.toBe("saved");
    expect(save).toHaveBeenCalledWith(ID, "Ručna kopija");
  });

  it("waits until the tab's changes are confirmed before it asks the server", async () => {
    let pending = 3;
    const { save, all } = deps({ unconfirmed: () => pending-- > 0 });
    const outcome = saveManualCopy(all);
    await vi.advanceTimersByTimeAsync(2);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expect(outcome).resolves.toBe("saved");
    expect(pending).toBeLessThan(0);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("makes no copy of an older text when the changes stay unconfirmed", async () => {
    const { save, all } = deps({ unconfirmed: () => true, waitMs: 10 });
    const outcome = saveManualCopy(all);
    await vi.advanceTimersByTimeAsync(10);
    await expect(outcome).resolves.toBe("unconfirmed");
    expect(save).not.toHaveBeenCalled();
  });

  it("makes no copy of a submitted work", async () => {
    const { save, all } = deps({ may: () => false });
    await expect(saveManualCopy(all)).resolves.toBe("locked");
    expect(save).not.toHaveBeenCalled();
  });

  it("does not copy when the work was submitted while the changes were confirmed", async () => {
    let submitted = false;
    let polls = 0;
    // The work is submitted while the key waits for the first poll's changes to be confirmed.
    const { save, all } = deps({ may: () => !submitted, unconfirmed: () => { submitted = true; return polls++ < 1; } });
    const outcome = saveManualCopy(all);
    await vi.advanceTimersByTimeAsync(1);
    await expect(outcome).resolves.toBe("locked");
    expect(save).not.toHaveBeenCalled();
  });

  it.each([
    [{ kind: "alreadySaved", revision: 7 }, "alreadySaved"],
    [{ kind: "noSavedRevision" }, "noSavedRevision"],
    [{ kind: "signedOut" }, "signedOut"],
    [{ kind: "unavailable" }, "failed"],
  ] as const)("reads the server's %o as %s", async (answer, outcome) => {
    const { all } = deps({ save: async () => answer as CheckpointResult });
    await expect(saveManualCopy(all)).resolves.toBe(outcome);
  });

  it("reads a thrown request as not saved", async () => {
    const { all } = deps({ save: async () => { throw new Error("mreža"); } });
    await expect(saveManualCopy(all)).resolves.toBe("failed");
  });
});

describe("manualCopyNote", () => {
  it("says the copy is on the server only for a copy the server kept", () => {
    expect(manualCopyNote("saved")).toEqual({ text: "Kopija je spremljena na poslužitelju.", tone: "neutral" });
    for (const outcome of ["alreadySaved", "locked", "unconfirmed", "noSavedRevision", "signedOut", "failed"] as const) {
      expect(manualCopyNote(outcome).text).not.toBe("Kopija je spremljena na poslužitelju.");
    }
    expect(manualCopyNote("unconfirmed").tone).toBe("error");
    expect(manualCopyNote("failed").tone).toBe("error");
  });
});

describe("listenManualCopyKey", () => {
  it("takes Ctrl+S from the browser, makes one copy and says so", async () => {
    const { save, say, all } = deps();
    const stop = listenManualCopyKey(all);
    const event = press({ key: "s", ctrlKey: true });
    expect(event.defaultPrevented).toBe(true);
    await settle();
    expect(save).toHaveBeenCalledWith(ID, "Ručna kopija");
    expect(say).toHaveBeenCalledWith("Kopija je spremljena na poslužitelju.", "neutral");
    stop();
  });

  it("does not make a second copy while the first is being made, but still keeps the browser's save away", async () => {
    let finish: (value: CheckpointResult) => void = () => {};
    const { save, all } = deps({ save: vi.fn(() => new Promise<CheckpointResult>((resolve) => { finish = resolve; })) });
    const stop = listenManualCopyKey(all);
    press({ key: "s", ctrlKey: true });
    await settle();
    const second = press({ key: "s", ctrlKey: true });
    expect(second.defaultPrevented).toBe(true);
    expect(all.save).toHaveBeenCalledTimes(1);
    finish({ kind: "saved", revision: 3 });
    await settle();
    press({ key: "s", metaKey: true });
    await settle();
    expect(all.save).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
    stop();
  });

  it("ignores a held key's repeats", async () => {
    const { save, all } = deps();
    const stop = listenManualCopyKey(all);
    const held = press({ key: "s", ctrlKey: true, repeat: true });
    expect(held.defaultPrevented).toBe(true);
    await settle();
    expect(save).not.toHaveBeenCalled();
    stop();
  });

  it("leaves the key alone while a dialog is open, as the sample does", async () => {
    const { save, all } = deps();
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    dialog.setAttribute("aria-modal", "true");
    document.body.append(dialog);
    const stop = listenManualCopyKey(all);
    expect(press({ key: "s", ctrlKey: true }).defaultPrevented).toBe(false);
    await settle();
    expect(save).not.toHaveBeenCalled();
    stop();
  });

  it("leaves other keys, Ctrl+Alt+S and a key already taken alone", async () => {
    const { save, all } = deps();
    const stop = listenManualCopyKey(all);
    expect(press({ key: "s" }).defaultPrevented).toBe(false);
    expect(press({ key: "s", ctrlKey: true, altKey: true }).defaultPrevented).toBe(false);
    const taken = new KeyboardEvent("keydown", { key: "s", ctrlKey: true, cancelable: true });
    taken.preventDefault();
    document.dispatchEvent(taken);
    await settle();
    expect(save).not.toHaveBeenCalled();
    stop();
  });

  it("says nothing after it stopped, and listens no more", async () => {
    let finish: (value: CheckpointResult) => void = () => {};
    const { say, all } = deps({ save: () => new Promise<CheckpointResult>((resolve) => { finish = resolve; }) });
    const stop = listenManualCopyKey(all);
    press({ key: "s", ctrlKey: true });
    await settle();
    stop();
    finish({ kind: "saved", revision: 2 });
    await settle();
    expect(say).not.toHaveBeenCalled();
    expect(press({ key: "s", ctrlKey: true }).defaultPrevented).toBe(false);
  });

  it("says why no copy was made when the server refuses", async () => {
    const { say, all } = deps({ save: async () => ({ kind: "unavailable" }) });
    const stop = listenManualCopyKey(all);
    press({ key: "s", ctrlKey: true });
    await settle();
    expect(say).toHaveBeenCalledWith("Kopija nije napravljena. Tekst na ovom uređaju je netaknut.", "error");
    stop();
  });
});
