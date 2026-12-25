// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../../src/client/api.ts";
import { createEventDisputes, MAX_DISPUTE_LENGTH } from "../../../../../../../src/client/event-disputes.ts";
import type { ProcessSummaryV1 } from "../../../../../../../src/client/process-summary.ts";

import SummaryPanel, { type SummaryPanelProps } from "./SummaryPanel";

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented record and marks: two sessions, two pastes, one gap.
const BASE_URL = "https://ductura.example.invalid";
const DOC = "izmisljeni-rad-0001";
const SUMMARY: ProcessSummaryV1 = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 2, items: [
    { from: "2026-10-20T16:05:00.000Z", to: "2026-10-20T17:40:00.000Z" },
    { from: "2026-11-05T18:00:00.000Z", to: "2026-11-05T20:05:00.000Z" },
  ] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [
    { at: { from: "2026-10-20T16:30:00.000Z", to: "2026-10-20T16:35:00.000Z" }, characters: 640, origin: "not_observed" },
    { at: { from: "2026-11-05T18:30:00.000Z", to: "2026-11-05T18:35:00.000Z" }, characters: 320, origin: "not_observed" },
  ] },
  gaps: { evidenceKind: "observed", items: [{ previousEndedAt: "2026-10-20T17:40:00.000Z", nextStartedAt: "2026-11-05T18:00:00.000Z" }] },
  recordState: "has_gaps",
};
const MARK = { disputeId: "00000000-0000-4000-8000-0000000000d1", kind: "dispute", eventId: "paste/2026-11-05t18:30:00.000z/2026-11-05t18:35:00.000z/320/0", text: "Ogledno: lijepljenje iz mojih bilješki.", createdAt: "2026-11-21T09:15:00.123Z" };
const FIRST_SESSION = "session/2026-10-20t16:05:00.000z/0";
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ERROR = (code: string, status: number) => ({ error: code, code, messageKey: "errors.x", status, requestId: MARK.disputeId });

type Answer = (method: string) => Response;

function server(answer: Answer) {
  const fetchImpl = vi.fn(async (_url: URL | RequestInfo, init?: RequestInit) => answer(init?.method ?? "GET"));
  return { port: createEventDisputes(createApi({ baseUrl: BASE_URL, fetchImpl })), fetchImpl };
}

const base: SummaryPanelProps = {
  summary: { kind: "ready", summary: SUMMARY }, notes: { kind: "ready", notes: [] }, submitted: false, confirmed: true,
  online: true, workHref: "/student/radni-prostor/a-1", onRetry: () => undefined, onAddNote: async () => ({ kind: "unavailable" }) as never, onNoteAdded: () => undefined,
};

describe("process summary with event disputes (WEB-1305 in E-8)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (props: SummaryPanelProps) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(SummaryPanel, props)); });
    return host;
  };
  const MARKS = '[aria-label="Dopune i osporavanja događaja"]';
  const marks = (host: HTMLElement) => [...host.querySelectorAll(`${MARKS} li`)].map((li) => li.textContent?.replace(/^(Dopuna|Osporavanje)/, "") ?? "");
  // An event's card: its title and the line under it, without the marks in its foot.
  const eventText = (host: HTMLElement) => [...host.querySelectorAll("li[data-event]")].map((li) => li.children[1]?.textContent ?? "");
  const gets = (fetchImpl: ReturnType<typeof server>["fetchImpl"]) => fetchImpl.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET");
  const posts = (fetchImpl: ReturnType<typeof server>["fetchImpl"]) => fetchImpl.mock.calls.filter(([, init]) => init?.method === "POST");

  it("reads the marks of every event with one GET for the work and shows each under its own event", async () => {
    const { port, fetchImpl } = server(() => json(200, { disputes: [MARK] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    expect(gets(fetchImpl)).toHaveLength(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(`${BASE_URL}/api/v1/works/${DOC}/event-disputes`);
    const pastes = [...host.querySelectorAll('li[data-event^="paste/"]')];
    expect(pastes).toHaveLength(2);
    expect(pastes[0]?.textContent).not.toContain(MARK.text);
    expect(pastes[1]?.textContent).toContain(MARK.text);
    // Five events (two sessions, two pastes, one gap), each with its two actions.
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === "Ospori opis")).toHaveLength(5);
  });

  it("an old place in a list and an event no longer listed stand apart, under no event", async () => {
    const old = { ...MARK, eventId: "pastes/1", text: "Ogledno: staro mjesto." };
    const gone = { ...MARK, disputeId: "00000000-0000-4000-8000-0000000000d3", eventId: MARK.eventId.replace("/320/", "/210/"), text: "Ogledno: kraći umetak." };
    const { port } = server(() => json(200, { disputes: [old, gone] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    for (const li of host.querySelectorAll("li[data-event]")) expect(li.textContent).not.toContain("Ogledno:");
    const apart = [...host.querySelectorAll("li[data-apart]")].map((li) => li.textContent);
    expect(apart).toHaveLength(2);
    expect(apart[0]).toMatch(/^Nije zabilježeno uz koji događaj\..*Ogledno: staro mjesto\./);
    expect(apart[1]).toMatch(/^Zalijepljeno 210 znakova, .*Ogledno: kraći umetak\./);
    expect(host.textContent).toContain("Dopune bez događaja na popisu");
  });

  it("a mark stays under its own paste when a lower limit lists more of them before it", async () => {
    const listed = [{ at: SUMMARY.pastes.listed[0]!.at, characters: 120, origin: "not_observed" as const }, ...SUMMARY.pastes.listed];
    const { port } = server(() => json(200, { disputes: [MARK] }));
    const host = await mount({ ...base, summary: { kind: "ready", summary: { ...SUMMARY, pastes: { ...SUMMARY.pastes, listedAboveCharacters: 100, listed } } }, disputes: { port, documentId: DOC } });
    const marked = [...host.querySelectorAll("li[data-event]")].filter((li) => li.textContent!.includes(MARK.text));
    expect(marked.map((li) => li.getAttribute("data-event"))).toEqual([MARK.eventId]);
    expect(host.querySelector("li[data-apart]")).toBeNull();
  });

  it("a failed read is said once, and the events read as they do without marks", async () => {
    const plain = eventText(await mount(base));
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const { port, fetchImpl } = server(() => json(503, ERROR("unavailable", 503)));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    expect(gets(fetchImpl)).toHaveLength(1);
    expect(host.textContent?.split("Dopune i osporavanja trenutačno nije moguće učitati.").length).toBe(2);
    expect(eventText(host)).toEqual(plain);
  });

  const write = async (host: HTMLElement, text: string) => {
    const open = [...host.querySelectorAll("button")].find((b) => b.textContent === "Ospori opis") as HTMLButtonElement;
    await act(async () => { open.click(); });
    const area = document.querySelector("textarea") as HTMLTextAreaElement;
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    act(() => { set?.call(area, text); area.dispatchEvent(new Event("input", { bubbles: true })); });
    const send = [...document.querySelectorAll("button")].find((b) => b.textContent === "Pošalji") as HTMLButtonElement;
    await act(async () => { send.click(); });
  };

  it("a dispute is shown only after the server's 201 confirms it", async () => {
    const { port, fetchImpl } = server((method) => method === "POST"
      ? json(201, { disputeId: "00000000-0000-4000-8000-0000000000d2", createdAt: "2026-11-22T10:00:00.000Z" })
      : json(200, { disputes: [] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    await write(host, "Ogledno: sesija je bila kraća.");
    expect(posts(fetchImpl)).toHaveLength(1);
    expect(JSON.parse(String(posts(fetchImpl)[0]?.[1]?.body))).toEqual({ eventId: FIRST_SESSION, kind: "dispute", text: "Ogledno: sesija je bila kraća.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(marks(host)).toEqual(["Ogledno: sesija je bila kraća."]);
    expect(host.querySelector(`li[data-event="${FIRST_SESSION}"]`)?.querySelector(MARKS)?.textContent).toContain("Ogledno: sesija je bila kraća.");
    expect(gets(fetchImpl)).toHaveLength(1);
  });

  it("a refused dispute is not shown", async () => {
    const { port, fetchImpl } = server((method) => method === "POST" ? json(503, ERROR("unavailable", 503)) : json(200, { disputes: [] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    await write(host, "Ogledno: ovo poslužitelj nije zabilježio.");
    expect(posts(fetchImpl)).toHaveLength(1);
    expect(marks(host)).toEqual([]);
  });

  it(`a text over ${MAX_DISPUTE_LENGTH} characters is never sent`, async () => {
    const { port, fetchImpl } = server(() => json(200, { disputes: [] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    await write(host, "x".repeat(MAX_DISPUTE_LENGTH + 1));
    expect(posts(fetchImpl)).toHaveLength(0);
    expect(marks(host)).toEqual([]);
  });

  it("without a document the summary stands alone and reads nothing", async () => {
    const host = await mount(base);
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === "Ospori opis")).toHaveLength(0);
  });
});
