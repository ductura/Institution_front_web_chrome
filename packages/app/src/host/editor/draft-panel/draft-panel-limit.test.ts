// @vitest-environment jsdom
// F4-PM2-R15: a purpose beyond the server's 200 is refused in the panel with a message, never cut silently. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EMPTY_PLAN } from "./draft-model";
import { versionedTestApi, type PlanApi, type PlanRead } from "./plan-test-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { id, entries } = vi.hoisted(() => {
  const make = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  return { id: make, entries: Array.from({ length: 201 }, (_, i) => ({ key: make(i + 1), number: String(i + 1), title: `P${i + 1}`, level: 1 })) };
});

vi.mock("../../../../../editor-core/src/outline/index.ts", async (original) => {
  const real = await original<typeof import("../../../../../editor-core/src/outline/index.ts")>();
  const snapshot = { ...real.EMPTY_TOC, entries, editable: false };
  return { ...real, createTocStore: () => ({ subscribe: () => () => {}, getSnapshot: () => snapshot }) };
});

vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOut: () => false }));

import { DraftPanelHost } from "./DraftPanelHost";

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("Draft panel purposes beyond 200", () => {
  it("shows a message and writes nothing for the 201st purpose", async () => {
    const purposes = Object.fromEntries(entries.slice(0, 200).map((e) => [e.key, "svrha"]));
    const writes: unknown[] = [];
    const plans: PlanApi = {
      read: async () => ({ kind: "ready", plan: { ...EMPTY_PLAN, purposes } }) as PlanRead,
      write: async (_d, plan) => { writes.push(plan); return "saved"; },
    };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(DraftPanelHost, { editor: null, documentId: "doc-1", storage: null, plans: versionedTestApi(plans) })); });
    const last = host.querySelector(`[data-chapter="${id(201)}"] textarea`) as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(last, "nova");
      last.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.textContent).toContain("najviše 200 svrha");
    expect(last.value).toBe("");
    await act(async () => { last.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(writes.every((p) => Object.keys((p as { purposes: object }).purposes).length === 200)).toBe(true);
  });
});
