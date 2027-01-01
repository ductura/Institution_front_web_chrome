import type { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";
import type { IsolatedEdit, IsolatedEditContext } from "../../../../../../src/components/editor/isolated-edit";
import type { CheckpointResult, postTimeMachineCheckpoint } from "../../../../../../src/client/time-machine";

import { commitFixWithPoint } from "./fix-checkpoint";
import { fixCheckpointHr as t } from "./messages.hr";

function setup() {
  const doc = {};
  const editor = { isEditable: true, isDestroyed: false, state: { doc }, view: { composing: false } };
  const transaction = { before: doc, docChanged: true } as Transaction;
  const apply = vi.fn(() => true);
  const current = vi.fn(() => true);
  const before = { revision: 3 };
  const context = { before, editor, apply, current: () => true };
  const run = vi.fn(async (operation: (context: IsolatedEditContext) => Promise<boolean>) => {
    editor.isEditable = false;
    const value = await operation(context as unknown as IsolatedEditContext);
    return { kind: value ? "confirmed" : "unchanged", before, value };
  });
  const save = vi.fn<typeof postTimeMachineCheckpoint>(async (): Promise<CheckpointResult> => ({ kind: "saved", revision: 3 }));
  const commit = commitFixWithPoint(editor as unknown as Editor, "rad", { run } as unknown as IsolatedEdit, save);
  return { editor, transaction, current, save, run, apply, before, context, commit };
}

describe("R-139 saving a correction boundary", () => {
  it.each(["saved", "alreadySaved"] as const)("applies only after the same revision is kept (%s)", async kind => {
    const { commit, transaction, current, save, apply } = setup();
    save.mockResolvedValue({ kind, revision: 3 });
    expect(await commit(transaction, current)).toEqual({ applied: true });
    expect(save).toHaveBeenCalledExactlyOnceWith("rad", "Prije ispravka", undefined, 3);
    expect(save).toHaveBeenCalledBefore(apply);
    expect(apply).toHaveBeenCalledExactlyOnceWith(transaction);
  });

  it("never names another tab's newer revision, even when the response would stop the correction", async () => {
    const { commit, transaction, current, save, apply, before } = setup();
    before.revision = 8;
    const latest = 9;
    const named: number[] = [];
    save.mockImplementation(async (_id, _name, _api, expected) => {
      if (expected !== undefined && expected !== latest) return { kind: "unavailable" };
      named.push(latest);
      return { kind: "saved", revision: latest };
    });
    expect(await commit(transaction, current)).toEqual({ applied: false, message: t.stopped });
    expect(apply).not.toHaveBeenCalled();
    expect(named).toEqual([]);
    expect(save).toHaveBeenCalledExactlyOnceWith("rad", t.name, undefined, 8);
  });

  it("tells the held edit when the correction is no longer wanted", async () => {
    const { commit, transaction, current, run } = setup();
    await commit(transaction, current);
    const { wanted } = (run.mock.calls[0] as unknown as [unknown, { wanted: () => boolean }])[1];
    expect(wanted()).toBe(true);
    current.mockReturnValue(false);
    expect(wanted()).toBe(false);
  });

  it.each<CheckpointResult>([
    { kind: "noSavedRevision" }, { kind: "unavailable" }, { kind: "signedOut" },
    { kind: "saved", revision: 4 }, { kind: "alreadySaved", revision: 2 },
  ])("rejects a missing or different checkpoint %o", async result => {
    const { commit, transaction, current, save, apply } = setup();
    save.mockResolvedValue(result);
    expect(await commit(transaction, current)).toEqual({ applied: false, message: t.stopped });
    expect(apply).not.toHaveBeenCalled();
  });

  it.each(["closed", "changed", "locked", "destroyed", "composing"])("checks again after saving: %s", async reason => {
    const { commit, transaction, current, save, editor, context, apply } = setup();
    save.mockImplementation(async () => {
      if (reason === "closed") current.mockReturnValue(false);
      if (reason === "changed") editor.state.doc = {};
      if (reason === "locked") context.current = () => false;
      if (reason === "destroyed") editor.isDestroyed = true;
      if (reason === "composing") editor.view.composing = true;
      return { kind: "saved", revision: 3 };
    });
    expect((await commit(transaction, current)).applied).toBe(false);
    expect(apply).not.toHaveBeenCalled();
  });

  it("says at once that it stopped when there is no connection, without holding the sheet", async () => {
    const { commit, transaction, current, run, save, apply, editor } = setup();
    vi.stubGlobal("navigator", { onLine: false });
    try {
      expect(await commit(transaction, current)).toEqual({ applied: false, message: t.stopped });
    } finally { vi.unstubAllGlobals(); }
    expect(run).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(apply).not.toHaveBeenCalled();
    expect(editor.isEditable).toBe(true);
  });

  it("does not name an empty initial revision", async () => {
    const { commit, transaction, current, before, save } = setup();
    before.revision = 0;
    expect((await commit(transaction, current)).applied).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it("does not claim that a dispatched change was saved after a conflict", async () => {
    const { commit, transaction, current, run } = setup();
    run.mockResolvedValue({ kind: "conflict", applied: true } as never);
    expect(await commit(transaction, current)).toEqual({ applied: true, message: t.check });
  });
});
