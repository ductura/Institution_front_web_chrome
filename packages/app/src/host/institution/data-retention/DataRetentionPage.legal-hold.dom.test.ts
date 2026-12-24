// @vitest-environment jsdom
// The page over its real client: what a refused, unanswered or accepted hold leaves in the form. Invented ids only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import DataRetentionPage from "./DataRetentionPage";
import { retentionMessages as t } from "./messages.hr";

vi.mock("../../settings/region/use-region", () => {
  const region = { dateTime: (at: string) => at };
  return { useRegion: () => region };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = PAGES.find((p) => p.path === "/ustanova/cuvanje-podataka") as Page;
const FIELDS = [t.holds.subjectType, t.holds.subject, t.holds.caseReference] as const;
const ENTRY = ["work", "w-1", "K-1"];
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refusal = (status: number) => () => json(status, { error: "refused", code: "refused", messageKey: "errors.refused", status });

let root: Root | null = null;
let host: HTMLElement | null = null;
let answer: () => Response = refusal(500);
let sent: unknown[] = [];

beforeEach(() => {
  sent = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if ((init?.method ?? "GET") !== "GET") {
      sent.push(JSON.parse(String(init?.body)));
      return answer();
    }
    return url.includes("legal-holds") ? json(200, { holds: [] }) : refusal(500)();
  });
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.unstubAllGlobals();
});

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 10)); });
const control = (label: string) => {
  const own = [...host!.querySelectorAll("label")].find((l) => l.textContent === label)!;
  return document.getElementById(own.htmlFor) as HTMLInputElement | HTMLSelectElement;
};
const entry = () => FIELDS.map((label) => control(label).value);

/** Opens the holds tab, fills the form with `ENTRY` and sends it. */
async function place() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(DataRetentionPage)));
  });
  await settle();
  await act(async () => { [...host!.querySelectorAll<HTMLElement>("[role=tab]")].find((tab) => tab.textContent === t.tabHolds)!.click(); });
  FIELDS.forEach((label, i) => {
    const element = control(label);
    const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    act(() => {
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(element, ENTRY[i]);
      element.dispatchEvent(new Event(element instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    });
  });
  await act(async () => { control(t.holds.subject).closest("form")!.requestSubmit(); });
  await settle();
  expect(sent).toEqual([{ subjectType: "work", subjectId: "w-1", caseReference: "K-1", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) }]);
}

describe("the place form on the data retention page", () => {
  it.each<[string, () => Response, string]>([
    ["a refused hold (403)", refusal(403), t.errors.forbidden],
    ["an unknown subject (404)", refusal(404), t.errors.missingSubject],
    ["refused values (422)", refusal(422), t.errors.invalid],
    ["no answer", () => { throw new TypeError("offline"); }, t.errors.placeUnconfirmed],
  ])("%s says why and keeps the entry", async (_name, given, message) => {
    answer = given;
    await place();
    expect(control(t.holds.subject).closest("form")!.querySelector("[role=alert]")?.textContent).toBe(message);
    expect(entry()).toEqual(ENTRY);
    expect(control(t.holds.subject).disabled).toBe(false);
  });

  it("an accepted hold is confirmed and empties the form", async () => {
    answer = () => json(201, { holdId: "a1301000-0000-4000-8000-000000000001" });
    await place();
    expect(host!.querySelector("[role=status]")?.textContent).toBe(t.holds.placed);
    expect(entry()).toEqual(["", "", ""]);
  });
});
