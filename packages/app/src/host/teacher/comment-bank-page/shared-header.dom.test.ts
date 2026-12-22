// @vitest-environment jsdom
// ARH-E7: only the bank page asks the server for entries colleagues shared. The mentor's library shows no mark of
// whose entry it is, so it must keep reading the old shape. Real ports and client; only the network is faked.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import { MentorLibrary } from "../n06/MentorLibrary";
import BankPageRoot from "./BankPageRoot";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/banka-komentara" }, role: "teacher" } as unknown as HostValue;

let root: Root;
const bankReads: (string | null)[] = [];

beforeEach(() => {
  bankReads.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const bank = url.endsWith("/teacher/comment-bank");
    if (bank) bankReads.push(new Headers(input instanceof Request ? input.headers : init?.headers).get("prefer"));
    return new Response(JSON.stringify(bank ? { entries: [] } : { courses: [] }), { status: 200, headers: { "content-type": "application/json" } });
  }));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});
const show = (screen: ReactElement) => act(async () => { root.render(h(HostContext.Provider, { value: HOST }, screen)); });

it("the bank page asks for shared entries", async () => {
  await show(h(BankPageRoot));
  await vi.waitFor(() => expect(bankReads).toEqual(["include-shared-entries"]));
});

it("the mentor's library reads the bank without asking for them", async () => {
  await show(h(MentorLibrary, { documentId: "work", open: "templates", onClose: () => {}, onInsert: () => {} }));
  await vi.waitFor(() => expect(bankReads).toEqual([null]));
});
