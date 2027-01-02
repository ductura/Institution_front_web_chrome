// @vitest-environment jsdom
// The picture on a read sheet and in the replay: only the recorded bytes, or the author's blurred copy when the
// answer says so. Invented bytes only.
import { webcrypto } from "node:crypto";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { readAttachment } from "@/client/work-attachments";
import { sha256Hex } from "@/components/editor/rich/table-image/attachment";
import type { ImageNode } from "@/domain/document/schema";

import V4Image from "./V4Image";

vi.mock("@/client/work-attachments", () => ({ readAttachment: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const RECORDED = new Uint8Array([1, 2, 3]);
const COPY = new Uint8Array([4, 5, 6]);
let root: Root | null = null;

beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto);
  vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: () => {} }));
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: () => {} } as never);
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function drawn(extra: { blurred?: true; sha256?: string }): Promise<boolean> {
  vi.mocked(readAttachment).mockResolvedValue({ kind: "ready", bytes: COPY, mediaType: "image/png", sha256: (await sha256Hex(COPY))!, pixelWidth: 1, pixelHeight: 1, ...extra });
  const node = { id: "slika", type: "image", widthPercent: 50, align: "center", landscape: false, attachmentId: "prilog", attachmentSha256: (await sha256Hex(RECORDED))! } as unknown as ImageNode;
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => { root!.render(h(V4Image, { node, number: 1 })); });
  const status = () => host.querySelector("[data-image-status]");
  // Each attempt flushes React; one act around the whole wait would hold the update back.
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(status()?.textContent ?? "").not.toMatch(/učitav/i);
  });
  const left = status()?.textContent;
  // A picture that is not drawn must say so, not merely still be loading.
  if (left !== undefined) expect(left).toMatch(/ne može prikazati/i);
  return left === undefined;
}

it("draws the blurred copy, whose hash is not the recorded one", async () => {
  expect(await drawn({ blurred: true })).toBe(true);
});

it("refuses other bytes that are not said to be a blurred copy", async () => {
  expect(await drawn({})).toBe(false);
});

it("refuses a copy whose bytes do not match its own hash", async () => {
  expect(await drawn({ blurred: true, sha256: "0".repeat(64) })).toBe(false);
});
