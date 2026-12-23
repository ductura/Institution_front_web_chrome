// @vitest-environment jsdom
// ARH-S9b: a message beside a work whose answer was lost, against a server that keeps one record per requestKey.
// Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { WorkMessages } from "./WorkMessages";
import { workMessagesHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Row = { id: string; senderRole: "student" | "teacher"; text: string; createdAt: string };
let rows: Row[];
let keys: Map<string, Row>;
/** What the next sends get instead of an answer: `lost` is written and `dropped` is not, a number is a refusal before writing. */
let faults: ("lost" | "dropped" | number)[];
let listFails: boolean;
let onList: (() => void) | undefined;
let doc = 0;
let root: Root | undefined;
let host: HTMLElement;

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const store = (text: string, senderRole: Row["senderRole"] = "student"): Row => {
  const row = { id: `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, "0")}`, senderRole, text, createdAt: `2026-10-01T10:00:${String(rows.length).padStart(2, "0")}.000Z` };
  rows.push(row);
  return row;
};
const server = async (_: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  if ((init?.method ?? "GET") === "GET") {
    onList?.();
    return listFails ? json(503, { error: "unavailable", code: "unavailable" }) : json(200, { messages: rows });
  }
  const fault = faults.shift();
  if (typeof fault === "number") return json(fault, { error: "x", code: fault === 401 ? "unauthorized" : "invalid_input" });
  if (fault === "dropped") throw new TypeError("lost");
  const { text, requestKey } = JSON.parse(String(init?.body)) as { text: string; requestKey: string };
  const row = keys.get(requestKey) ?? store(text);
  keys.set(requestKey, row);
  if (fault === "lost") throw new TypeError("lost");
  return json(201, row);
};

beforeEach(() => {
  rows = []; keys = new Map(); faults = []; listFails = false; onList = undefined; doc += 1;
  vi.stubGlobal("fetch", vi.fn(server));
});
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 20)); });
const onSessionEnd = vi.fn();
const current = () => true;
const mount = async () => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(WorkMessages, { role: "student", documentId: `00000000-0000-4000-8000-0000000001${String(doc).padStart(2, "0")}`, current, onSessionEnd })); });
  await settle();
};
const field = () => host.querySelector("textarea")!;
const write = (text: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
  field().dispatchEvent(new Event("input", { bubbles: true }));
});
const press = async () => {
  await act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  await settle();
};
const texts = () => rows.map(({ text }) => text);

it("a lost Da, then Hvala., then Da are three messages", async () => {
  await mount();
  faults = ["lost"];
  await write("Da"); await press();
  expect(field().value).toBe("");
  expect(host.textContent).not.toContain(t.failed);
  expect(host.querySelectorAll("li")).toHaveLength(1);
  await write("Hvala."); await press();
  await write("Da"); await press();
  expect(texts()).toEqual(["Da", "Hvala.", "Da"]);
  expect(host.querySelectorAll("li")).toHaveLength(3);
});

it("they are three also when the list could not be read right after the loss", async () => {
  await mount();
  faults = ["lost"]; listFails = true;
  await write("Da"); await press();
  expect(field().value).toBe("Da");
  expect(host.textContent).toContain(t.failed);
  listFails = false;
  await write("Hvala."); await press();
  await write("Da"); await press();
  expect(texts()).toEqual(["Da", "Hvala.", "Da"]);
});

it("pressing again while the outcome is unknown writes one message", async () => {
  await mount();
  faults = ["lost"]; listFails = true;
  await write("Da"); await press(); await press();
  expect(texts()).toEqual(["Da"]);
  expect(field().value).toBe("");
});

it("an older message with the same text is not taken for the lost one", async () => {
  rows = []; store("Da"); store("Da", "teacher");
  await mount();
  faults = ["dropped"];
  await write("Da"); await press();
  expect(field().value).toBe("Da");
  expect(host.textContent).toContain(t.failed);
  await press();
  expect(rows).toHaveLength(3);
  expect(field().value).toBe("");
});

it("a text changed while the list was read stays in the field", async () => {
  await mount();
  faults = ["lost"];
  await write("Da");
  onList = () => {
    onList = undefined;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), "Da, hvala.");
    field().dispatchEvent(new Event("input", { bubbles: true }));
  };
  await press();
  expect(field().value).toBe("Da, hvala.");
  await press();
  expect(texts()).toEqual(["Da", "Da, hvala."]);
});

it("a message lost before the panel was opened again is a new one once the list shows it", async () => {
  await mount();
  faults = ["lost"]; listFails = true;
  await write("Da"); await press();
  act(() => root?.unmount());
  listFails = false;
  await mount();
  await write("Da"); await press();
  expect(texts()).toEqual(["Da", "Da"]);
});

it("a refusal after an unknown attempt does not say that the message was refused", async () => {
  await mount();
  faults = ["dropped", 422, 422];
  await write("Da"); await press(); await press();
  expect(host.textContent).toContain(t.failed);
  expect(host.textContent).not.toContain(t.rejected);
  await press();
  expect(host.textContent).toContain(t.rejected);
});
