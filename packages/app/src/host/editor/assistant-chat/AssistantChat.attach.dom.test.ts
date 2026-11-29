// @vitest-environment jsdom
// F4-EDI-R07 (prototype nf2.js asConvs and nf2AsAtt): each conversation in the Asistent card says
// whether the declaration attaches it, and "Priloži izjavi" or "Skini s izjave" changes that on the
// server. Nothing is offered while the attachments cannot be read, or once the work is read-only.
// The ports are fakes; every id and text is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../assistant-rules/assistant-rules", () => ({
  useAssignmentNotice: () => ({ kind: "available", readAt: null, view: { aiPolicy: "allowed", aiPurposes: ["proofreading"] } }),
}));

import { AssistantChatView } from "./AssistantChat";
import type { AssistantPort } from "./assistant-chat";
import { createAttachPort, type AttachOutcome, type AttachPort } from "./declaration-attach";
import { assistantChatHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "0f0e0d0c-0b0a-4908-8706-050403020707";
const C1 = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4701";
const C2 = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4702";

const port: AssistantPort = {
  ask: async () => ({ kind: "unavailable" }),
  read: async (id) => ({ kind: "ok", messages: [
    { seq: 1, role: "you", text: id === C1 ? "Izmišljeni prvi upit" : "Izmišljeni drugi upit", at: "2026-11-20T09:00:00Z" },
    { seq: 2, role: "assistant", text: "Izmišljeni odgovor.", at: "2026-11-20T09:00:05Z" },
  ] }),
  availability: async () => ({ kind: "ok", enabled: true }),
  remaining: async () => ({ kind: "unavailable" }),
  conversations: async () => ({ kind: "ok", conversations: [{ id: C1, purposeKey: "proofreading" }, { id: C2, purposeKey: "proofreading" }] }),
};

describe("F4-EDI-R07 Asistent: Priloži izjavi", () => {
  let root: Root | undefined;
  let scopes = 0;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  const mount = async (attachPort: AttachPort | undefined, readOnly = false) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    scopes += 1;
    await act(async () => {
      root?.render(h(AssistantChatView, { assignmentId: ASSIGNMENT, scope: `r07${scopes}`.padEnd(64, "0"), readOnly, port, attachPort }));
    });
    return host;
  };
  const conv = (host: HTMLElement, id: string) => host.querySelector<HTMLElement>(`[data-conversation="${id}"]`)!;
  const button = (host: HTMLElement, id: string) => conv(host, id).querySelector<HTMLButtonElement>("button");

  const fake = (attached: string[] | null, outcome: AttachOutcome = "saved") => {
    const calls: [string, string, boolean][] = [];
    let reads = 0;
    const attachPort: AttachPort = {
      attached: async () => { reads += 1; return attached === null ? null : new Set(attached); },
      set: async (a, id, on) => { calls.push([a, id, on]); return outcome; },
    };
    return { attachPort, calls, reads: () => reads };
  };

  it("shows the server's attachments and attaches one", async () => {
    const f = fake([C2]);
    const host = await mount(f.attachPort);
    expect(conv(host, C1).querySelector("summary")!.textContent).toContain(t.attach.notAttached);
    expect(conv(host, C2).querySelector("summary")!.textContent).toContain(t.attach.attached);
    expect(button(host, C1)!.textContent).toBe(t.attach.on);
    expect(button(host, C1)!.getAttribute("aria-pressed")).toBe("false");
    expect(button(host, C2)!.textContent).toBe(t.attach.off);
    expect(host.textContent).toContain(t.attach.lead.trim());

    await act(async () => { button(host, C1)!.click(); });
    expect(f.calls).toEqual([[ASSIGNMENT, C1, true]]);
    expect(button(host, C1)!.textContent).toBe(t.attach.off);
    expect(button(host, C1)!.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[data-attach-note]")!.textContent).toBe(t.attach.saved);
  });

  it("takes one off", async () => {
    const f = fake([C2]);
    const host = await mount(f.attachPort);
    await act(async () => { button(host, C2)!.click(); });
    expect(f.calls).toEqual([[ASSIGNMENT, C2, false]]);
    expect(conv(host, C2).querySelector("summary")!.textContent).toContain(t.attach.notAttached);
    expect(host.querySelector("[data-attach-note]")!.textContent).toBe(t.attach.removed);
  });

  it("a conflict keeps the server's state, says so and reads it again", async () => {
    const f = fake([], "conflict");
    const host = await mount(f.attachPort);
    const before = f.reads();
    await act(async () => { button(host, C1)!.click(); });
    const note = host.querySelector("[data-attach-note]")!;
    expect(note.getAttribute("role")).toBe("alert");
    expect(note.textContent).toBe(t.attach.conflict);
    expect(button(host, C1)!.textContent).toBe(t.attach.on);
    expect(f.reads()).toBe(before + 1);
  });

  it("a failed write changes nothing", async () => {
    const f = fake([], "unavailable");
    const host = await mount(f.attachPort);
    await act(async () => { button(host, C1)!.click(); });
    expect(host.querySelector("[data-attach-note]")!.textContent).toBe(t.attach.unavailable);
    expect(conv(host, C1).querySelector("summary")!.textContent).toContain(t.attach.notAttached);
  });

  it("offers nothing when the attachments cannot be read", async () => {
    const host = await mount(fake(null).attachPort);
    expect(button(host, C1)).toBeNull();
    expect(conv(host, C1).querySelector("summary")!.textContent).not.toContain(t.attach.notAttached);
    expect(host.textContent).not.toContain(t.attach.lead.trim());
  });

  it("offers nothing without a port", async () => {
    const host = await mount(undefined);
    expect(button(host, C1)).toBeNull();
  });

  it("read-only: shows the state, offers no change", async () => {
    const host = await mount(fake([C1]).attachPort, true);
    expect(conv(host, C1).querySelector("summary")!.textContent).toContain(t.attach.attached);
    expect(button(host, C1)).toBeNull();
  });
});

describe("F4-EDI-R07 createAttachPort over the declaration step's ports", () => {
  const chat = (id: string, attached: boolean | null) => ({ n: 1, date: "20. 11. 2026.", required: false, entries: [], conversationId: id, attached });
  const ready = (chats: unknown[], extra: Record<string, unknown> = {}) => ({
    kind: "read" as const, confirmed: false, statement: { kind: "unavailable" } as never,
    view: { kind: "ready", recorded: [], declared: null, chats, question: null, ...extra } as never,
  });

  it("reads the attached ids", async () => {
    const p = createAttachPort({ read: async () => ready([chat(C1, true), chat(C2, false)]), attach: async () => "saved" });
    expect([...(await p.attached(ASSIGNMENT))!]).toEqual([C1]);
  });

  it("is null when the attachments or the list cannot be read, or the person is signed out", async () => {
    expect(await createAttachPort({ read: async () => ready([chat(C1, null)]) }).attached(ASSIGNMENT)).toBeNull();
    expect(await createAttachPort({ read: async () => ready([], { chatsUnavailable: true }) }).attached(ASSIGNMENT)).toBeNull();
    expect(await createAttachPort({ read: async () => ({ kind: "signedOut" }) }).attached(ASSIGNMENT)).toBeNull();
  });

  it("passes the write to the step's attach, and says unavailable without one", async () => {
    const calls: unknown[] = [];
    const p = createAttachPort({ read: async () => ready([]), attach: async (...a) => { calls.push(a); return "stale"; } });
    expect(await p.set(ASSIGNMENT, C1, true)).toBe("stale");
    expect(calls).toEqual([[ASSIGNMENT, C1, true]]);
    expect(await createAttachPort({ read: async () => ready([]) }).set(ASSIGNMENT, C1, true)).toBe("unavailable");
  });
});
