import { expect, it, vi } from "vitest";
import type { TextAnchor } from "@/domain/collaboration";
import { locatePrevious, previousPassage } from "./previous-passage";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", () => ({ createApi: () => api }));

const anchor = { nodeId: "n", quote: "vrt", startHint: 6, endHint: 9, prefix: "Kišni ", suffix: "." } as TextAnchor;
const old = { kind: "paragraph", change: "removed", text: "Kišni vrt." } as const;
const added = { kind: "paragraph", change: "added", text: "Kišni vrt u gradu." } as const;

it("requires the exact passage and current text and rejects duplicate passages", () => {
  expect(locatePrevious([old, added], 1, anchor, added.text)).toMatchObject({ kind: "textMatch", before: "Kišni ", after: "." });
  expect(locatePrevious([old, old, added], 1, anchor, added.text).kind).toBe("notInVersion");
  expect(locatePrevious([old, added], 1, anchor, "drugo").kind).toBe("notInVersion");
  expect(locatePrevious([old, added], 1, { ...anchor, prefix: "Drugi " }, added.text).kind).toBe("notInVersion");
});

it("shares an in-flight comparison and rejects a different pair of revisions", async () => {
  const pending = new Map();
  const read = () => previousPassage("rad", 1, 2, anchor, added.text, pending);
  api.mockResolvedValueOnce({ ok: true, body: { from: 1, to: 2, blocks: [old, added] } });
  expect((await Promise.all([read(), read()])).map(r => r.kind)).toEqual(["textMatch", "textMatch"]);
  expect(api).toHaveBeenCalledTimes(1);
  expect(pending.size).toBe(0);
  api.mockResolvedValueOnce({ ok: true, body: { from: 1, to: 3, blocks: [old, added] } });
  expect((await read()).kind).toBe("unavailable");
});
