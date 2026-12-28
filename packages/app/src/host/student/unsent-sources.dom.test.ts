// @vitest-environment jsdom
// What the student's pages still hold after a field closed, or in a field that alone does not say what it is about:
// each says so when the session ends (shared/unsent). Every text is invented.
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { UnsentSources } from "../shared/unsent/unsent-source";
import type { Held, UnsentSource } from "../shared/unsent/unsent-text";
import { requestText } from "./courses/extension-request/messages.hr";
import RequestPanel from "./courses/extension-request/RequestPanel";
import { WorkTags } from "./courses/WorkTags";
import { worksText } from "./courses/WorksPage.messages.hr";
import StudentInterview from "./interview/StudentInterview";

vi.mock("../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TEXT = "Ogledni tekst studenta.";

describe("the student's unsent texts", () => {
  let root: Root;
  let host: HTMLDivElement;
  let sources: Set<UnsentSource>;
  beforeEach(() => { sources = new Set(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  const render = (node: ReactNode) => act(async () => { root.render(h(UnsentSources, { value: sources }, node)); });
  const press = (name: string) => act(async () => { [...host.querySelectorAll("button")].find((one) => one.textContent?.startsWith(name))!.click(); });
  const type = (field: HTMLTextAreaElement | HTMLInputElement, text: string) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field) as object, "value")!.set!.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const held = (text = TEXT): Held[] => [...sources].flatMap((source) => source(text) ?? []);

  it("names the task of a reason whose form was closed", async () => {
    const port = { read: async () => ({ kind: "ready" as const, requests: [] }), file: vi.fn(), withdraw: vi.fn() };
    await render(h(RequestPanel, { assignmentId: "z1", taskTitle: "Ogledni esej", kind: "extension", dueAt: "2099-01-01T00:00:00Z", port: port as never }));
    await press(requestText.openExtension);
    await type(host.querySelector("textarea")!, TEXT);
    await press(requestText.cancel);
    expect(host.querySelector("textarea")).toBeNull();
    expect(held()).toEqual([{ fill: false, about: "Ogledni esej" }]);
    expect(held("Drugi tekst")).toEqual([]);
  });

  it("names the work of a tag", async () => {
    await render(h(WorkTags, { workId: "r1", workTitle: "Ogledni seminar", tags: [] }));
    await press(worksText.openTag);
    await type(host.querySelector("input")!, TEXT);
    expect(held()).toEqual([{ fill: false, about: "Ogledni seminar" }]);
  });

  it("holds an answer of the interview whose box was closed", async () => {
    const initial = { kind: "ready", workTitle: null, slot: null, heldAt: null, attachments: [], explanations: [], questions: [{ id: "p1", paragraphRef: "7", text: "Ogledno pitanje" }] };
    await render(h(StudentInterview, { port: { read: vi.fn(), explain: vi.fn() } as never, documentId: "d1", initial: initial as never }));
    await act(async () => { host.querySelector<HTMLButtonElement>("button[aria-expanded]")!.click(); });
    await type(host.querySelector("textarea")!, TEXT);
    await act(async () => { host.querySelector("textarea")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(host.querySelector("textarea")).toBeNull();
    expect(held()).toEqual([{ fill: true }]);
  });
});
