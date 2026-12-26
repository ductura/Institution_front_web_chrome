import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({ useLocalUnconfirmed: () => ({ now: () => false }) }));
import type { CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { pointBeforeImport } from "./import-point";
import { importPointHr as t } from "./import-point.messages.hr";

// R-139 (attack plan Ductus#2111 c.8052793124, items 1 and 2).
const saving = (kind: CheckpointResult["kind"]) => vi.fn(async () => ({ kind, revision: 3 }) as CheckpointResult);
afterEach(() => { vi.unstubAllGlobals(); });

describe("pointBeforeImport", () => {
  it("lets the import go on for a named state, an already named one and a work with nothing saved", async () => {
    for (const kind of ["saved", "alreadySaved", "noSavedRevision"] as const) {
      const save = saving(kind);
      expect(await pointBeforeImport("w", { unconfirmed: () => false, save })).toBeNull();
      expect(save).toHaveBeenCalledExactlyOnceWith("w", "Prije uvoza");
    }
  });

  it("stops for every other answer", async () => {
    expect(await pointBeforeImport("w", { unconfirmed: () => false, save: saving("signedOut") })).toBe(t.signedOut);
    expect(await pointBeforeImport("w", { unconfirmed: () => false, save: saving("unavailable") })).toBe(t.unavailable);
  });

  it("names nothing while the last changes are not on the server", async () => {
    const save = saving("saved");
    expect(await pointBeforeImport("w", { unconfirmed: () => true, save, waitMs: 200 })).toBe(t.unsent);
    expect(save).not.toHaveBeenCalled();
  });

  it("stops if an edit was made and even confirmed during the request", async () => {
    let count = 1;
    const save = async (): Promise<CheckpointResult> => {
      count++;
      return { kind: "saved", revision: 1 };
    };
    expect(await pointBeforeImport("w", { unconfirmed: () => false, edits: () => count, save })).toBe(t.changed);
  });

  it("does not request a checkpoint after cancellation", async () => {
    const save = saving("saved");
    await pointBeforeImport("w", { unconfirmed: () => false, current: () => false, save });
    expect(save).not.toHaveBeenCalled();
  });

  it("does not start without a network", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const save = saving("saved");
    expect(await pointBeforeImport("w", { unconfirmed: () => false, save })).toBe(t.offline);
    expect(save).not.toHaveBeenCalled();
  });
});
