import { describe, expect, it, vi } from "vitest";

import type { DocumentSnapshot } from "./document-saver";
import { keepSheetText } from "./sheet-text";

const shot = (over: Partial<DocumentSnapshot> = {}): DocumentSnapshot => ({ state: "LOCAL_DURABLE", failure: null, capacity: "ok", ...over });

function sheet(start: DocumentSnapshot | null, { writes = true, dirty = false, after }: { writes?: boolean; dirty?: boolean; after?: DocumentSnapshot } = {}) {
  const now = { snapshot: start, dirty };
  const save = vi.fn(async () => { now.dirty = false; if (after) now.snapshot = after; });
  return { save, ask: (over: { save?: () => Promise<void>; limitMs?: number } = {}) => keepSheetText({ writes: () => writes, dirty: () => now.dirty, snapshot: () => now.snapshot, save, ...over }) };
}

describe("keepSheetText", () => {
  it("a text the device has is not saved again", async () => {
    const { ask, save } = sheet(shot());
    expect(await ask()).toBe("kept");
    expect(save).not.toHaveBeenCalled();
  });

  it("a failed write is tried once more: saved when it goes through, unkept when it fails again", async () => {
    const failed = shot({ state: "ERROR", failure: "quota" });
    const again = sheet(failed, { after: shot() });
    expect(await again.ask()).toBe("saved");
    const still = sheet(failed);
    expect(await still.ask()).toBe("unkept");
    expect(still.save).toHaveBeenCalledOnce();
  });

  it("a letter still in the pause before its save is saved first", async () => {
    expect(await sheet(shot(), { dirty: true }).ask()).toBe("saved");
  });

  it("a save that does not answer or throws leaves the text unkept", async () => {
    const typed = shot({ state: "EDITING" });
    expect(await sheet(typed).ask({ save: () => new Promise(() => {}), limitMs: 5 })).toBe("unkept");
    expect(await sheet(typed).ask({ save: () => Promise.reject(new Error("ogledni kvar")) })).toBe("unkept");
  });

  it("a tab that does not write the work cannot tell", async () => {
    expect(await sheet(shot(), { writes: false }).ask()).toBe("unknown");
    expect(await sheet(null).ask()).toBe("unknown");
  });
});
