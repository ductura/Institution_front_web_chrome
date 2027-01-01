// @vitest-environment jsdom
// R-9: beside a paragraph, which recorded transfers it holds, when, and which AI level applied. Synthetic ids only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AiTransfers, transferPlaces } from "./AiTransfers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const A = "00000000-0000-4000-8000-0000000019f1", B = "00000000-0000-4000-8000-0000000019f2";
const current = () => true;

async function shown(respond: () => Promise<Response>, onJump = vi.fn()) {
  const fetch = vi.fn(respond);
  vi.stubGlobal("fetch", fetch);
  const box = document.body.appendChild(document.createElement("div"));
  await act(async () => {
    root = createRoot(box);
    root.render(h(AiTransfers, { documentId: "izmisljeni-rad", current, places: [{ aiTransferId: A, index: 3 }, { aiTransferId: B, index: 5 }], onJump }));
  });
  await act(async () => { await new Promise(done => setTimeout(done, 0)); });
  return { box, fetch, rows: () => [...box.querySelectorAll("li button")].map(b => b.textContent) };
}
const ok = (transfers: unknown) => async () => Response.json({ transfers });

describe("AI transfers of a paragraph", () => {
  it("takes one place per transfer from the changes that carry one", () => {
    expect(transferPlaces([{ index: 1 }, { index: 3, aiTransferId: A }, { index: 4, aiTransferId: A }, { index: 5, aiTransferId: B }]))
      .toEqual([{ aiTransferId: A, index: 3 }, { aiTransferId: B, index: 5 }]);
  });

  it("shows when each was recorded and the level of that time, and jumps to the change", async () => {
    const onJump = vi.fn();
    const view = await shown(ok([
      { aiTransferId: A, transferredAt: "2026-12-31T10:05:00.000Z", aiLevel: null },
      { aiTransferId: B, transferredAt: "2026-12-31T10:20:00.000Z", aiLevel: { key: "uz_izjavu", nameHr: "AI uz izjavu" } },
    ]), onJump);
    const [first, second] = view.rows();
    expect(first).toContain("Promjena 3");
    expect(first).toContain("11:05");
    expect(first).toContain("razina AI-ja tada nije poznata");
    expect(second).toContain("razina AI-ja tada: AI uz izjavu");
    expect(view.box.textContent).not.toMatch(/%|autorstv/i);
    await act(async () => view.box.querySelectorAll<HTMLButtonElement>("li button")[1]!.click());
    expect(onJump).toHaveBeenCalledWith(5);
    expect(view.fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the transfers of the record when the server cannot say when", async () => {
    const view = await shown(async () => new Response("<!doctype html>", { status: 404 }));
    expect(view.rows()).toEqual(["Promjena 3", "Promjena 5"]);
    expect(view.box.textContent).toContain("Vrijeme i razina AI-ja trenutačno nisu dostupni.");
  });

  it("says so for a transfer the answer leaves out", async () => {
    const view = await shown(ok([]));
    expect(view.rows()[0]).toContain("za ovaj prijenos nisu dostupni");
  });
});
