// @vitest-environment jsdom
// ED-CIJELI D12 (mentor2.js det(..., !!nNew)): the Poruke section opens by itself when the other side wrote something new.
// Messages are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { claimDevice, forgetPersonOnDevice } from "@/client/device-forget";
import * as api from "@/client/work-messages";

import { WorkMessages } from "./WorkMessages";
import { readMessagesSeen, writeMessagesSeen } from "./seen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/work-messages", async (original) => ({ ...(await original<typeof import("@/client/work-messages")>()), readWorkMessages: vi.fn(), sendWorkMessage: vi.fn() }));

const DOC = "izmisljeni-rad-0002";
const message = (id: string, senderRole: "student" | "teacher", createdAt: string) =>
  ({ id, senderRole, text: `Ogledna poruka ${id}`, createdAt });

describe("WorkMessages", () => {
  let root: Root | undefined;
  let host: HTMLElement;
  beforeEach(() => { localStorage.clear(); vi.mocked(api.readWorkMessages).mockReset(); });
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (messages: unknown[]) => {
    vi.mocked(api.readWorkMessages).mockResolvedValue({ ok: true, status: 200, body: { messages } } as never);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(WorkMessages, { role: "teacher", documentId: DOC, current: () => true, onSessionEnd: vi.fn() })); });
  };

  it("opens the section once when the student wrote after the last visit, and draws no middle dot", async () => {
    writeMessagesSeen(DOC, "teacher", Date.parse("2026-10-01T10:00:00Z"));
    await mount([message("a1", "student", "2026-10-02T10:00:00Z")]);
    expect(host.querySelector("details")?.open).toBe(true);
    expect(host.querySelector("summary")?.textContent).toContain("1 novo");
    expect(host.textContent).not.toContain("·");
  });

  it("does not count the messages as read while its tab panel is hidden, only once the panel is shown", async () => {
    const before = Date.parse("2026-10-01T10:00:00Z");
    writeMessagesSeen(DOC, "teacher", before);
    vi.mocked(api.readWorkMessages).mockResolvedValue({ ok: true, status: 200, body: { messages: [message("a1", "student", "2026-10-02T10:00:00Z")] } } as never);
    const panel = document.createElement("div");
    panel.setAttribute("role", "tabpanel");
    panel.hidden = true;
    document.body.append(panel);
    root = createRoot(panel);
    await act(async () => { root?.render(h(WorkMessages, { role: "teacher", documentId: DOC, current: () => true, onSessionEnd: vi.fn() })); });
    expect(panel.querySelector("details")?.open).toBe(true);
    expect(readMessagesSeen(DOC, "teacher")).toBe(before);
    await act(async () => { panel.hidden = false; await Promise.resolve(); });
    expect(readMessagesSeen(DOC, "teacher")).toBeGreaterThan(before);
  });

  it("records no visit once the device is no longer the same person's", async () => {
    claimDevice("a".repeat(64));
    await mount([message("a1", "student", "2026-10-02T10:00:00Z")]);
    const details = host.querySelector("details")!;
    const toggle = async (open: boolean) => { await act(async () => { details.open = open; details.dispatchEvent(new Event("toggle")); }); };
    await toggle(true);
    expect(readMessagesSeen(DOC, "teacher")).toBeGreaterThan(0);
    await toggle(false);
    forgetPersonOnDevice();
    await toggle(true);
    expect(readMessagesSeen(DOC, "teacher")).toBeNull();
    claimDevice("b".repeat(64));
    await toggle(false);
    await toggle(true);
    expect(readMessagesSeen(DOC, "teacher")).toBeNull();
  });

  it("stays closed when nothing is new", async () => {
    writeMessagesSeen(DOC, "teacher", Date.parse("2026-10-05T10:00:00Z"));
    await mount([message("a1", "student", "2026-10-02T10:00:00Z")]);
    expect(host.querySelector("details")?.open).toBe(false);
  });
});
