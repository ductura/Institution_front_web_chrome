import { expect, it, vi } from "vitest";

import { readOnce } from "./text-once";
import type { TextRead } from "./text-read";

const TEXT: TextRead = { kind: "text", text: { revision: 1, blocks: [], marks: [], skipped: 0 } };

it("reads a work once for every caller, and each work on its own", async () => {
  const call = vi.fn(async () => TEXT);
  const once = readOnce(call);
  expect(await Promise.all([once("a"), once("a")])).toEqual([TEXT, TEXT]);
  await once("a");
  await once("b");
  expect(call.mock.calls).toEqual([["a"], ["b"]]);
});

it("asks again after an answer without a text", async () => {
  const call = vi.fn<(id: string) => Promise<TextRead>>().mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValue(TEXT);
  const once = readOnce(call);
  expect((await once("a")).kind).toBe("unavailable");
  expect((await once("a")).kind).toBe("text");
});
