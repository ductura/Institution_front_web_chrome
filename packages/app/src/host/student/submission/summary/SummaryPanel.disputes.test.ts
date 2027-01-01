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
const MARK = { disputeId: "00000000-0000-4000-8000-0000000000d1", kind: "dispute", eventId: "pastes/1", text: "Ogledno: lijepljenje iz mojih bilješki.", createdAt: "2026-11-21T09:15:00.123Z" };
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

  it("names the submitted version on a source reported after the submission, and only there (R-146)", async () => {
    const note = { id: "n1", text: "Ogledna napomena.", createdAt: "2026-12-20T21:00:00.000Z" };
    const late = { ...note, id: "n2", text: "Izostavljen je ogledni izvor.", selfReport: { revision: 3 } };
    const host = await mount({ ...base, submitted: true, notes: { kind: "ready", notes: [note, late] } });
    const rows = [...host.querySelectorAll("#sb-notes li")].map((li) => li.textContent ?? "");
    expect(rows.map((row) => row.includes("izostavljen izvor naveden nakon predaje, predana verzija 3"))).toEqual([false, true]);
  });
  const marks = (host: HTMLElement) => [...host.querySelectorAll(`${MARKS} li`)].map((li) => li.textContent?.replace(/^(Dopuna|Osporavanje)/, "") ?? "");
  // An event's row: its title and the line under it, without the marks in its foot.
  const eventText = (host: HTMLElement) => [...host.querySelectorAll("li[data-event]")].map((li) => li.children[0]?.textContent ?? "");
  const gets = (fetchImpl: ReturnType<typeof server>["fetchImpl"]) => fetchImpl.mock.calls.filter(([, init]) => (init?.method ?? "GET") === "GET");
  const posts = (fetchImpl: ReturnType<typeof server>["fetchImpl"]) => fetchImpl.mock.calls.filter(([, init]) => init?.method === "POST");

  it("reads the marks of every event with one GET for the work and shows each under its own event", async () => {
    const { port, fetchImpl } = server(() => json(200, { disputes: [MARK] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    expect(gets(fetchImpl)).toHaveLength(1);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(`${BASE_URL}/api/v1/works/${DOC}/event-disputes`);
    const pastes = [...host.querySelectorAll('li[data-event^="pastes/"]')];
    expect(pastes).toHaveLength(2);
    expect(pastes[0]?.textContent).not.toContain(MARK.text);
    expect(pastes[1]?.textContent).toContain(MARK.text);
    // Five events (two sessions, two pastes, one gap), each with its two actions.
    expect([...host.querySelectorAll("button")].filter((b) => b.textContent === "Ospori opis")).toHaveLength(5);
  });

  it.each([
    [403, "forbidden", false], [404, "not_found", false],
    [403, "forbidden", true], [404, "not_found", true],
  ] as const)("keeps events but offers no actions after %i %s (submitted %s)", async (status, code, submitted) => {
    const { port, fetchImpl } = server(() => json(status, ERROR(code, status)));
    const host = await mount({ ...base, submitted, disputes: { port, documentId: DOC },
      confirmedWork: { documentId: DOC, revision: 3 } });
    expect(gets(fetchImpl)).toHaveLength(1);
    expect(eventText(host)).toHaveLength(5);
    expect(host.querySelectorAll("[data-fact]")).toHaveLength(9);
    expect(host.textContent).not.toContain("Ospori opis");
    expect(host.textContent).not.toContain("Dopuni opis");
    expect(host.textContent).not.toContain("Nema dopuna ni osporavanja.");
    expect(host.textContent?.split("Za ovaj rad nije moguće otvoriti dopune i osporavanja.")).toHaveLength(2);
    expect(marks(host)).toEqual([]);
    expect(posts(fetchImpl)).toHaveLength(0);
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

  it("offers both actions on confirmed summary facts, persists the exact key and separates versions", async () => {
    const { port, fetchImpl } = server((method) => method === "POST"
      ? json(201, { disputeId: "00000000-0000-4000-8000-0000000000d2", createdAt: "2026-11-22T10:00:00.000Z" })
      : json(200, { disputes: [{ ...MARK, eventId: "summary/v1/2/editing" }] }));
    const props = { ...base, disputes: { port, documentId: DOC }, confirmedWork: { documentId: DOC, revision: 3 } };
    const host = await mount(props);
    const groups = [...host.querySelectorAll<HTMLElement>("[data-fact]")];
    expect(groups.map((g) => g.dataset.fact)).toEqual(
      ["editing", "first", "last", "sessions", "break", "record", "pastes", "threshold", "gaps"].map((name) => "summary/v1/3/" + name),
    );
    for (const group of groups) {
      expect(group.getAttribute("aria-label")).toContain("verzija 3");
      expect(group.textContent).toContain("Dopuni opis");
      expect(group.textContent).toContain("Ospori opis");
    }
    expect(host.textContent).not.toContain(MARK.text);
    await write(groups[3]!, "Dva dijela iste sesije.");
    expect(JSON.parse(String(posts(fetchImpl)[0]?.[1]?.body))).toMatchObject({
      eventId: "summary/v1/3/sessions", kind: "dispute", text: "Dva dijela iste sesije.",
    });
    expect(marks(groups[3]!)).toEqual(["Dva dijela iste sesije."]);
    await act(async () => root?.render(h(SummaryPanel, { ...props, submitted: true })));
    expect(marks(host)).toEqual(["Dva dijela iste sesije."]);
    await act(async () => root?.render(h(SummaryPanel, { ...props, confirmedWork: { documentId: DOC, revision: 2 } })));
    expect(marks(host)).toEqual([MARK.text]);
    expect(gets(fetchImpl)).toHaveLength(1);
  });

  it("does not bind an unconfirmed revision or another document to the summary", async () => {
    const { port } = server(() => json(200, { disputes: [] }));
    const props = { ...base, disputes: { port, documentId: DOC } };
    const host = await mount(props);
    expect(host.querySelector("[data-fact]")).toBeNull();
    for (const confirmedWork of [{ documentId: "drugi", revision: 2 }, { documentId: DOC, revision: 0 }]) {
      await act(async () => root?.render(h(SummaryPanel, { ...props, confirmedWork })));
      expect(host.querySelector("[data-fact]")).toBeNull();
    }
  });

  it("a dispute is shown only after the server's 201 confirms it", async () => {
    const { port, fetchImpl } = server((method) => method === "POST"
      ? json(201, { disputeId: "00000000-0000-4000-8000-0000000000d2", createdAt: "2026-11-22T10:00:00.000Z" })
      : json(200, { disputes: [] }));
    const host = await mount({ ...base, disputes: { port, documentId: DOC } });
    await write(host, "Ogledno: sesija je bila kraća.");
    expect(posts(fetchImpl)).toHaveLength(1);
    expect(JSON.parse(String(posts(fetchImpl)[0]?.[1]?.body))).toEqual({ eventId: "sessions/0", kind: "dispute", text: "Ogledno: sesija je bila kraća.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(marks(host)).toEqual(["Ogledno: sesija je bila kraća."]);
    expect(host.querySelector('li[data-event="sessions/0"]')?.querySelector(MARKS)?.textContent).toContain("Ogledno: sesija je bila kraća.");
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
