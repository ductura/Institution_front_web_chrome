// @vitest-environment jsdom
// ED-VRIJEME-ZAGREB-SLANJE: the proof deadline is a day in Europe/Zagreb, whatever the device's zone.
// All data is invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DOC } from "./literature-fixture";
import { literatureOf } from "./literature-model";
import { LiteratureView } from "./TeacherBibliographyHost";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

const GUIDANCE = { canWrite: true, seenAt: null, requests: [],
  sources: [{ id: "s1", label: "Ogledni priručnik", requirement: "recommended" as const, proofCount: 0, createdAt: "2026-11-01T10:00:00.000Z" }] };
const READY = { kind: "ready", revision: 9, savedMinute: "2026-11-22T10:00:00.000Z", literature: literatureOf(DOC) } as const;

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; vi.unstubAllEnvs(); });

/** Types the instruction and the day in the request dialogue, sends it, and returns what left the form. */
async function send(now: string, day: string) {
  const onRequest = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(h(LiteratureView, {
    state: READY, role: "teacher", submitted: false, seen: null, overview: false, message: "", guidance: GUIDANCE,
    dialogue: { kind: "request", sourceId: "s1" }, today: () => new Date(now), onRequest,
    onRetry: () => {}, onOverview: () => {}, onMarkSeen: () => {},
  })));
  const set = (el: HTMLInputElement | HTMLTextAreaElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await set(host.querySelector("textarea")!, "Potvrdi");
  await set(host.querySelector<HTMLInputElement>('input[type="date"]')!, day);
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent === "Pošalji zahtjev")!;
  await act(async () => { button.click(); });
  return { sent: onRequest.mock.calls[0]?.[2] as string | undefined, text: host.textContent! };
}

describe.each(["UTC", "Europe/Zagreb", "America/Los_Angeles", "Pacific/Auckland"])("proof deadline with TZ=%s", (zone) => {
  it("ends the chosen day in Zagreb, in winter and in summer", async () => {
    vi.stubEnv("TZ", zone);
    expect((await send("2026-11-01T10:00:00Z", "2026-12-01")).sent).toBe("2026-12-01T22:59:59.000Z");
    act(() => root?.unmount()); document.body.innerHTML = "";
    expect((await send("2026-11-01T10:00:00Z", "2027-07-01")).sent).toBe("2027-07-01T21:59:59.000Z");
  });
  it("takes today in Zagreb as the earliest day", async () => {
    vi.stubEnv("TZ", zone);
    // 23:30 UTC on 30 November is already 1 December in Zagreb.
    const past = await send("2026-11-30T23:30:00Z", "2026-11-30");
    expect(past.sent).toBeUndefined();
    expect(past.text).toContain("Odaberite rok koji nije prošao.");
    act(() => root?.unmount()); document.body.innerHTML = "";
    expect((await send("2026-11-30T23:30:00Z", "2026-12-01")).sent).toBe("2026-12-01T22:59:59.000Z");
  });
});
