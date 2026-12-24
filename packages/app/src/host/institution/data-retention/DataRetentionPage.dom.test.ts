// @vitest-environment jsdom
// ARH-W2: a legal hold whose answer never came is said to be unconfirmed and the list is read again. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext } from "../../context";
import { actionsHr } from "../../shared/actions/messages.hr";
import DataRetentionPage from "./DataRetentionPage";
import { retentionMessages as t } from "./messages.hr";

/** What the page answered to LegalHolds.onPlace: the component keeps the entry on false and does not catch a rejection. */
const answers = vi.hoisted(() => [] as unknown[]);
vi.mock("@ductura/ui", async (original) => {
  const ui = await original<typeof import("@ductura/ui")>();
  const LegalHolds = (props: Parameters<typeof ui.LegalHolds>[0]) => ui.LegalHolds({
    ...props,
    onPlace: (input) => {
      const answer = props.onPlace(input);
      answers.push(answer);
      return answer;
    },
  });
  return { ...ui, LegalHolds };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const HOLD = {
  holdId: "b1301000-0000-4000-8000-000000000001", subjectType: "work", subjectId: "rad-izm-1", caseReference: "IZM-2026-001",
  placedBy: "d1301000-0000-4000-8000-000000000001", placedAt: "2026-11-20T09:00:00.000Z", releasedBy: null, releasedAt: null,
};
let reads = 0;

async function mount(write: () => Response | Promise<Response>) {
  reads = 0;
  answers.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url), "https://ductura.example.invalid").pathname;
    if (path.endsWith("/retention")) return Response.json({ classes: [] });
    if (init?.method === "POST") return write();
    reads += 1;
    return Response.json({ holds: [HOLD] });
  }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const value = { role: "admin", base: "/aplikacija", page: { label: "Čuvanje podataka" } } as never;
  await act(async () => { root.render(createElement(HostContext.Provider, { value }, createElement(DataRetentionPage))); });
  await settle();
  await act(async () => { [...host.querySelectorAll<HTMLElement>('[role="tab"]')].find((tab) => tab.textContent === t.tabHolds)?.click(); });
  await settle();
}
const field = (label: string) => [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label))!.control as HTMLInputElement | HTMLSelectElement;
const fill = (label: string, value: string) => act(async () => {
  const input = field(label);
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});
const press = async (label: string) => {
  await act(async () => { [...host.querySelectorAll("button")].filter((b) => b.textContent === label).at(-1)!.click(); });
  await settle();
};
const alerts = () => [...host.querySelectorAll('[role="alert"]')].map((el) => el.textContent);
async function place(caseReference = "IZM-2026-002") {
  await fill(t.holds.subjectType, "work");
  await fill(t.holds.subject, "rad-izm-2");
  await fill(t.holds.caseReference, caseReference);
  await press(t.holds.place);
}

afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("legal holds", () => {
  it.each([["a lost connection", () => Promise.reject(new TypeError("offline"))], ["a 503", () => Response.json({ code: "unavailable" }, { status: 503 })]] as const)(
    "%s while placing is unconfirmed and reads the list again", async (_name, write) => {
      await mount(write);
      const before = reads;
      await place();
      expect(alerts()).toContain(t.errors.placeUnconfirmed);
      expect(host.textContent).not.toContain(t.holds.placed);
      expect(reads).toBe(before + 1);
      expect(answers).toHaveLength(1);
      await expect(answers[0]).resolves.toBe(false);
    });

  it("a placed hold is a status and empties the form", async () => {
    await mount(() => Response.json({ holdId: "b1301000-0000-4000-8000-000000000002" }, { status: 201 }));
    await place();
    expect([...host.querySelectorAll('[role="status"]')].map((el) => el.textContent)).toContain(t.holds.placed);
    expect(field(t.holds.subject).value).toBe("");
    await expect(answers[0]).resolves.toBe(true);
  });

  it("a lost answer to a release is unconfirmed and reads the list again", async () => {
    await mount(() => Promise.reject(new TypeError("offline")));
    const before = reads;
    await press(t.holds.release);
    await act(async () => {
      const reason = [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(t.holds.reason))!.control as HTMLTextAreaElement;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(reason) as object, "value")!.set!.call(reason, "Ogledni razlog.");
      reason.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(t.holds.confirmRelease);
    expect(alerts()).toContain(t.errors.releaseUnconfirmed);
    expect(reads).toBe(before + 1);
  });

  it("a refusal after a lost answer says the first attempt may have been saved", async () => {
    const statuses = [503, 422];
    await mount(() => Response.json({ code: "refused" }, { status: statuses.shift()! }));
    await place("IZM-2026-102");
    await place("IZM-2026-102");
    expect(alerts()).toContain(actionsHr.afterUnknown.other);
    expect(alerts()).not.toContain(t.errors.invalid);
    expect(host.textContent).not.toContain(t.holds.placed);
  });

  it("a plain refusal keeps its own sentence", async () => {
    await mount(() => Response.json({ code: "refused" }, { status: 422 }));
    await place("IZM-2026-103");
    expect(alerts()).toContain(t.errors.invalid);
  });
});
