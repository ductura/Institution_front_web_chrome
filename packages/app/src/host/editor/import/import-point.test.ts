import { afterEach, describe, expect, it, vi } from "vitest";

const held = vi.hoisted(() => ({ value: false }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", () => ({
  useLocalUnconfirmed: () => ({ now: () => false }),
  useLocalIsolatedEditIfAny: () => ({
    async run(_read: unknown, options?: { wanted?: () => boolean }) {
      // The isolated reader temporarily makes the editor read-only before testing wanted().
      held.value = true;
      try {
        if (options?.wanted?.() === false) return { kind: "unavailable" };
        return { kind: "unchanged", before: { revision: 3 } };
      } finally { held.value = false; }
    },
  }),
}));
import type { CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { pointBeforeImport, useImportPoint } from "./import-point";
import { importPointHr as t } from "./import-point.messages.hr";

// R-139 (attack plan Ductus#2111 c.8052793124, items 1 and 2).
const saving = (kind: CheckpointResult["kind"]) => vi.fn(async () => ({ kind, revision: 3 }) as CheckpointResult);
afterEach(() => { vi.unstubAllGlobals(); });

describe("pointBeforeImport", () => {
  it("keeps a code import valid while the boundary reader itself holds editing", async () => {
    const api = vi.fn(async () => ({ ok: true, status: 200, body: { outcome: "saved", revision: 3 } }));
    const point = useImportPoint("w", api as unknown as Parameters<typeof useImportPoint>[1]);
    expect(await point(() => !held.value)).toBeNull();
    expect(api).toHaveBeenCalledExactlyOnceWith("work.checkpoints.post", {
      params: { documentId: "w" }, query: undefined, body: { name: "Prije uvoza", expectedRevision: 3 },
    });
  });

  it("lets the import go on for a named or previously named state on the same revision", async () => {
    for (const kind of ["saved", "alreadySaved"] as const) {
      const save = saving(kind);
      expect(await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => false, save })).toBeNull();
      expect(save).toHaveBeenCalledExactlyOnceWith("w", "Prije uvoza", 3);
    }
  });

  it("lets a verified revision zero continue without naming another tab's first save", async () => {
    const save = saving("saved");
    expect(await pointBeforeImport("w", { revision: async () => 0, unconfirmed: () => false, save })).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it("does not name a missing or invalid boundary, or one that moved while it was read", async () => {
    const save = saving("saved");
    for (const n of [null, -1, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(await pointBeforeImport("w", { revision: async () => n, unconfirmed: () => false, save })).toBe(t.unavailable);
    }
    let count = 0;
    expect(await pointBeforeImport("w", { revision: async () => ++count, unconfirmed: () => false, edits: () => count, save })).toBe(t.changed);
    expect(save).not.toHaveBeenCalled();
  });

  it("refuses a response for a different revision or a vanished revision", async () => {
    for (const kind of ["saved", "alreadySaved", "noSavedRevision"] as const) {
      expect(await pointBeforeImport("w", { revision: async () => 2, unconfirmed: () => false, save: saving(kind) })).toBe(t.changed);
    }
  });

  it("stops for every other answer", async () => {
    expect(await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => false, save: saving("signedOut") })).toBe(t.signedOut);
    expect(await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => false, save: saving("unavailable") })).toBe(t.unavailable);
  });

  it("names nothing while the last changes are not on the server", async () => {
    const save = saving("saved");
    expect(await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => true, save, waitMs: 200 })).toBe(t.unsent);
    expect(save).not.toHaveBeenCalled();
  });

  it("stops if an edit was made and even confirmed during the request", async () => {
    let count = 1;
    const save = async (): Promise<CheckpointResult> => {
      count++;
      return { kind: "saved", revision: 1 };
    };
    expect(await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => false, edits: () => count, save })).toBe(t.changed);
  });

  it("does not request a checkpoint after cancellation", async () => {
    const save = saving("saved");
    await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => false, current: () => false, save });
    expect(save).not.toHaveBeenCalled();
  });

  it("does not start without a network", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const save = saving("saved");
    expect(await pointBeforeImport("w", { revision: async () => 3, unconfirmed: () => false, save })).toBe(t.offline);
    expect(save).not.toHaveBeenCalled();
  });
});
