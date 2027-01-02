// @vitest-environment jsdom
// REPLAY-V4-WEB: the teacher's and the student's replay page over a work of document v4 (the new editor).
// Synthetic record: invented filler text only. The record goes through the real reading (loadReplay over
// the replay route), so the replayer is chosen by the step format of the record, as in the browser.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { REPLAY_PAGE_FORMAT, type ReplaySession } from "@/client/replay";
import { buildRecordV4, typeAtV4, V4_START_JCS, type V4Edit } from "@/client/replay-record/replay-record-v4.fixture";
import { V3_SOURCE } from "@/client/replay-record/replay-record-v3.fixture";
import { renderToStaticMarkup } from "react-dom/server";

import { CellDetails, cellBreaks, cellChange } from "./CellChange";
import { chartEvent } from "./chart-event";
import { replayBlocks } from "@/components/replay/replay-view";
import { canonicalToTiptapV5, tiptapToCanonicalV4 } from "@/editor/interop-v4";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import type { ReplayPlayerChange, ReplayRecord } from "@/client/replay-record/replay-player";
import { REVISION_ZERO_NODE_ID, REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
import ReplayView from "@/components/replay/ReplayView";
import { messagesHr } from "@/lib/i18n/messages.hr";

import * as commentPort from "@/client/comments";
import { stepNotes } from "@/client/step-explanations";
import ReplayPage from "./ReplayPage";
import { StepAccess } from "./StepExplanation";
import { RemovedFromWork } from "./made/RemovedFromWork";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { recordLimitsMessages } from "../../shared/record-limits/messages.hr";
import { overviewHr } from "@/components/summary/ProcessSummaryView.messages.hr";
import { ProcessSummaryView, type ProcessSummaryV1 } from "@/components/summary/ProcessSummaryView";
import { momentMessages } from "./moment.messages.hr";
import { storyMessages } from "./story.messages.hr";
import StudentReplay from "./StudentReplay";
import { n09Messages as m, panelMessages as pm } from "./messages.hr";
import { barSpeed, closeSettings, openMore, openSettings, rowButton, switchOf } from "./settings.fixture";
import { DISPLAY_KEY } from "./display";
import { compareMessages as cm } from "./compare.messages.hr";
import { eventMessages as em } from "./event.messages.hr";
import { railMessages as rail } from "./rail.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The summary read of the teacher's page: not found unless a test gives a summary. Only its threshold of a large paste is used.
const summaryRead = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("@/client/process-summary", async (original) => ({ ...(await original<typeof import("@/client/process-summary")>()), fetchProcessSummary: summaryRead.fetch }));
beforeEach(() => { summaryRead.fetch.mockReset().mockResolvedValue({ kind: "notFound" }); });
// Whether a record that is not found is held back with the students' names (read.test.ts covers the reading itself).
const reads = vi.hoisted(() => ({ withheld: vi.fn() }));
vi.mock("../review/event-log/read", () => ({ recordWithheld: reads.withheld }));
beforeEach(() => { reads.withheld.mockReset().mockResolvedValue(false); });

const DOC = "00000000-0000-4000-8000-000000000004";
type V4Record = Awaited<ReturnType<typeof buildRecordV4>>;
let v4: V4Record;
beforeAll(async () => {
  // Text typed in two segments (no new paragraph: a split builds nodes through the editor package's own
  // prosemirror-model, which CI installs apart from src/client; the root replay test covers the split).
  v4 = await buildRecordV4([[typeAtV4(1, "Sintetična"), typeAtV4(11, " rečenica.")], [typeAtV4(21, " Druga rečenica.")]]);
});

// One writing session per segment.
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

/** The replay route over the v4 record, one segment a page; every other request is not found. */
function serveV4(sessions: readonly ReplaySession[], record = v4, marks: Pick<ReplayRecord, "restores" | "suggestions" | "resolutions" | "stepsNotReceived" | "arrivals"> = {}, start = V4_START_JCS, resumeDocuments: ReplayRecord["resumeDocuments"] = {}) {
  const replayed: number[] = [];
  const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith(`/api/v1/works/${DOC}/record-state`)) return Response.json({ state: "not_submitted", affected: null }, { headers: { "cache-control": "no-store" } });
    if (!url.endsWith("/api/v1/evidence/replay")) return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
    const { documentId, from } = JSON.parse(String(init?.body)) as { documentId: string; from: number };
    if (documentId !== DOC) return new Response(JSON.stringify({ error: "not_found" }), { status: 404 });
    replayed.push(from);
    const segments = record.segments.slice(from, from + 1);
    const end = from + segments.length;
    const page = {
      replayFormat: REPLAY_PAGE_FORMAT,
      segmentCount: record.segments.length,
      head: record.head,
      from,
      next: end < record.segments.length ? end : null,
      startDocument: from === 0 && record.segments.length > 0 ? start : null,
      segments,
      resumeDocuments: from === 0 ? {} : resumeDocuments,
      ...Object.fromEntries(Object.entries(marks).map(([key, value]) => [key, Object.fromEntries(Object.entries(value ?? {}).filter(([hash]) => record.hashes.slice(from, end).includes(hash)))])),
      ...(from === 0 ? { sessions } : {}),
    };
    return new Response(JSON.stringify(page), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetcher);
  return replayed;
}

let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
  window.localStorage.removeItem(DISPLAY_KEY);
});

async function mount(element: ReturnType<typeof h>): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(element));
  // Wait until the reading has settled into the player (or failed).
  await vi.waitFor(() => {
    const text = host.textContent ?? "";
    if (text.includes(m.loading) || text.includes(messagesHr.replay.loading)) throw new Error("still loading");
  });
  return host;
}

describe("the replay pages over a work of document v4 (REPLAY-V4-WEB)", () => {
  function viewButton(host: HTMLElement, view: "teacher" | "student") {
    return [...host.querySelectorAll<HTMLButtonElement>(`[aria-label="${overviewHr.perspective}"] button`)]
      .find(button => button.textContent === overviewHr[view])!;
  }
  function chooseView(host: HTMLElement, view: "teacher" | "student") {
    const button = viewButton(host, view);
    act(() => button.click());
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(viewButton(host, view === "teacher" ? "student" : "teacher").getAttribute("aria-pressed")).toBe("false");
  }

  it.each(["teacher", "student"] as const)("%s: compares the changed parts of notes and cells alongside their counts", async role => {
    const data = await buildRecordV4([[
      typeAtV4(1, "A"),
      s => s.tr.insert(2, s.schema.nodes.footnote!.create({ text: "More" })),
      s => s.tr.delete(2, 3),
      s => s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({
        nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", rows: [["A", "B"], ["23", "Riba"]],
        header: true, stripes: false, landscape: false,
      })),
      s => s.tr.replaceWith(s.doc.content.size - 1, s.doc.content.size, s.schema.nodes.table!.create({
        ...s.doc.lastChild!.attrs, rows: [["A", "B"], ["24", "Rib😀"]],
      })),
    ]]);
    serveV4(SESSIONS.slice(0, 1), data);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLButtonElement>('[data-session-panel] [aria-controls="rp-details"]')!.click());
    const view = host.querySelector("[data-explore]")!;
    const buttons = view.querySelectorAll<HTMLButtonElement>('[aria-label="Rezultati pretrage"] button');
    const check = (position: number, removed: string[], inserted: string[]) => {
      act(() => buttons[position - 1]!.click());
      const facts = [...view.querySelectorAll("details")].find(d => d.querySelector("summary")?.textContent === em.title)!;
      act(() => { facts.open = true; facts.dispatchEvent(new Event("toggle")); });
      const text = view.querySelector('[aria-label="Usporedba teksta"]')!;
      const content = (tag: string) => [...text.querySelectorAll(tag)].map(node => node.textContent);
      expect(facts.querySelector("dd")?.textContent).toContain(em.characters([...inserted.join("")].length, [...removed.join("")].length));
      expect([...facts.querySelectorAll("dt")].find(node => node.textContent === em.how)?.nextElementSibling?.querySelector("p")?.textContent).toBe("U uređivaču.");
      expect.soft(content("ins")).toEqual(inserted);
      expect.soft(content("del")).toEqual(removed);
      expect.soft(text.textContent).not.toContain("nema tekstualne razlike");
      return text.textContent!;
    };
    expect.soft(check(2, [], ["More"])).toContain("fusnot");
    expect.soft(check(3, ["More"], [])).toContain("fusnot");
    const cells = check(5, ["3", "a"], ["4", "😀"]);
    expect.soft(cells).toContain("Redak 2, stupac 1");
    expect.soft(cells).toContain("Redak 2, stupac 2");
    const list = [...view.querySelectorAll("details")].find(d => d.querySelector("summary")?.textContent === "Dodani i uklonjeni tekst po promjenama")!;
    act(() => { list.open = true; list.dispatchEvent(new Event("toggle")); });
    const last = list.querySelector("li:last-child")!;
    expect([...last.querySelectorAll("q")].map(node => node.textContent)).toEqual(["3", "4", "a", "😀"]);
  });

  it.each(["teacher", "student"] as const)("%s: opens an exact change inside a typing group from the text list", async role => {
    Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
    onTestFinished(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
    const data = await buildRecordV4([[typeAtV4(1, "A"), typeAtV4(2, "B"), typeAtV4(3, "C"), s => s.tr.delete(2, 4)]]);
    serveV4(SESSIONS.slice(0, 1), data);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLButtonElement>('[data-session-panel] [aria-controls="rp-details"]')!.click());
    const view = host.querySelector("[data-explore]")!;
    expect(view.querySelectorAll('[aria-label="Rezultati pretrage"] button')).toHaveLength(2);
    const list = [...view.querySelectorAll("details")].find(d => d.querySelector("summary")?.textContent === "Dodani i uklonjeni tekst po promjenama")!;
    const show = (open: boolean) => act(() => { list.open = open; list.dispatchEvent(new Event("toggle")); });
    expect(list.querySelector("ol")).toBeNull();
    show(true);
    expect([...list.querySelectorAll("q")].map(x => x.textContent)).toEqual(["A", "B", "C", "BC"]);
    const field = view.querySelector<HTMLSelectElement>('[aria-label="Vrsta promjene"]')!;
    const filter = (value: string) => act(() => { field.value = value; field.dispatchEvent(new Event("change", { bubbles: true })); });
    filter("delete");
    expect(list.querySelectorAll("button")).toHaveLength(1);
    expect(list.querySelector("button")?.textContent).toContain("Uklonjeno BC");
    filter("");
    show(false);
    expect(list.querySelector("ol")).toBeNull();
    show(true);
    act(() => list.querySelectorAll("button")[1]!.click());
    const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
    expect(win.querySelector("[role=status] b")?.textContent).toContain("Promjena 2 ");
    expect(win.querySelector("[role=document]")?.textContent).toBe("AB");
  });

  it.each(["teacher", "student"] as const)("%s: lists every active filter including zero and counts changes once", async role => {
    serveV4(SESSIONS);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLButtonElement>('[data-session-panel] [aria-controls="rp-details"]')!.click());
    const view = host.querySelector("[data-explore]")!;
    const count = view.querySelector("[data-hidden-count]")!;
    const reasons = () => [...count.querySelectorAll("li")].map(li => li.textContent);
    function choose(label: string, value: string) {
      const field = view.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
      act(() => {
        field.value = value;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
      expect(field.value).toBe(value);
    }
    expect(count.textContent).toBe("");
    choose("Vrsta promjene", "type");
    expect(count.querySelector("p")!.textContent).toBe("Promjene: prikazano 3 od 3, nije prikazano 0.");
    expect(reasons()).toEqual(["Druga vrsta promjene: 0"]);
    choose("Filtriraj po sesiji", "2");
    expect(count.querySelector("p")!.textContent).toBe("Promjene: prikazano 1 od 3, nije prikazano 2.");
    expect(reasons()).toEqual(["Izvan odabrane sesije: 2", "Druga vrsta promjene: 0"]);
    expect(count.querySelectorAll("p")).toHaveLength(1);
    const search = view.querySelector<HTMLInputElement>('input[type="search"]')!;
    const query = (text: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, text);
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    query("Druga");
    expect(reasons()).toEqual(["Izvan odabrane sesije: 2", "Druga vrsta promjene: 0", "Bez traženog teksta: 2"]);
    expect(count.querySelector("p")!.textContent).toBe("Promjene: prikazano 1 od 3, nije prikazano 2.");
    expect(count.textContent).toContain("Ista promjena može biti ubrojena u više razloga.");
    query("");
    choose("Vrsta promjene", "");
    expect(reasons()).toEqual(["Izvan odabrane sesije: 2"]);
    choose("Filtriraj po sesiji", "");
    expect(count.textContent).toBe("");
  });

  it.each(["teacher", "student"] as const)("%s: switching perspective preserves the process, position and access", async (role) => {
    const reads = serveV4(SESSIONS);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    await act(async () => { await Promise.resolve(); });
    expect(host.querySelector("[data-record-limits]")?.textContent).toContain(
      "Ako se sačuva samo dio zapisa, promjene u tom dijelu ne moraju odražavati tijek cijelog rada.",
    );
    expect(viewButton(host, role).getAttribute("aria-pressed")).toBe("true");
    const card = host.querySelector<HTMLDetailsElement>("[data-replay-contents]")!;
    expect(card.querySelector("summary")!.textContent).toContain("Događaji s koracima: 3. Praznine: 0");
    const beforeOpen = vi.mocked(fetch).mock.calls.length;
    act(() => card.querySelector("summary")!.click());
    expect(card.open).toBe(true);
    expect(card.textContent).toContain("Format koraka: ductus-edit-steps-v4.");
    expect(card.textContent).toContain("Trajanje rada nije poznato.");
    expect(card.textContent).toContain("za izjavu i komentare nisu dostupni");
    expect(card.querySelector("dd")!.textContent).toBe("3");
    expect(fetch).toHaveBeenCalledTimes(beforeOpen);
    const caption = host.querySelector("[data-process-caption]")!;
    const slider = host.querySelector<HTMLInputElement>("#rp-r")!;
    const position = slider.value;
    const process = host.querySelector("[data-made]")!.outerHTML;
    const route = location.href;
    const requests = vi.mocked(fetch).mock.calls.length;
    for (const view of [role === "teacher" ? "student" : "teacher", role] as const) {
      chooseView(host, view);
      expect(caption.textContent).toContain(view === "teacher" ? m.introSessions : messagesHr.replay.purpose);
      expect(caption.textContent?.includes(overviewHr.scope)).toBe(view !== role);
      expect(caption.textContent).toContain(m.noHidden);
      expect(host.querySelector("[data-made]")!.outerHTML).toBe(process);
      expect(host.querySelector("[data-replay-boundary]")!.textContent).toBe(m.checkedThrough(3));
      expect(host.querySelector("#rp-r")).toBe(slider);
      expect(slider.value).toBe(position);
      expect(location.href).toBe(route);
    }
    expect(fetch).toHaveBeenCalledTimes(requests);
    expect(summaryRead.fetch).toHaveBeenCalledTimes(1);
    expect(reads).toEqual([0, 1]);
  });

  it("keeps every summary field and every disclosure when changing the reading perspective", async () => {
    const summary: ProcessSummaryV1 = {
      summaryFormat: "ductus-process-summary-v1",
      sessions: { evidenceKind: "observed", count: 1, breakAboveMinutes: 30,
        items: [{ from: "2026-10-10T10:00:00.000Z", to: "2026-10-10T10:05:00.000Z" }] },
      pastes: { evidenceKind: "observed", listedAboveCharacters: 150, listed: [], smallerCount: 2 },
      gaps: { evidenceKind: "observed", items: [] },
      recordState: "complete",
    };
    const host = await mount(h(ProcessSummaryView, { summary }));
    host.querySelector("details")!.open = true;
    const facts = () => [...host.querySelectorAll("[data-part], [data-record-state]")].map(node => node.outerHTML);
    const before = facts();
    expect(before.length).toBeGreaterThan(4);
    for (const view of ["student", "teacher"] as const) {
      chooseView(host, view);
      expect(host.textContent).toContain(overviewHr.summaryCaptions[view]);
      expect(host.textContent).toContain(overviewHr.scope);
      expect(facts()).toEqual(before);
    }
  });

  it.each(["teacher", "student"] as const)("%s: filters by the first step's saved explanation without fetching again", async role => {
    serveV4(SESSIONS);
    const list = vi.spyOn(stepNotes, "list").mockResolvedValue({ kind: "ok", rows: [{
      eventId: `step-note/${v4.hashes[0]!}/2/1`, id: "00000000-0000-4000-8000-000000000001",
      context: "other", text: "Ogledno objašnjenje", supersedes: null, at: "2026-10-14T09:00:00.000Z",
    }] });
    try {
      const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
      await act(async () => host.querySelector<HTMLButtonElement>('[data-session-panel] [aria-controls="rp-details"]')!.click());
      const view = host.querySelector("[data-explore]")!;
      const field = [...view.querySelectorAll("label")].find(label => label.textContent!.startsWith("Spremljeno objašnjenje na prvom koraku ("))!;
      expect(field).toBeDefined();
      const requests = vi.mocked(fetch).mock.calls.length;
      act(() => field.click());
      expect(view.querySelector("[data-hidden-count] li")!.textContent).toBe("Bez sloja „Spremljeno objašnjenje na prvom koraku”: 2");
      expect(view.querySelector('[aria-live="polite"]:not([data-hidden-count])')!.textContent).toContain("promjena 2");
      const note = view.querySelector("[data-step-explanation]")!;
      expect(note.textContent).not.toContain("Ogledno objašnjenje");
      const open = note.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
      expect(open.getAttribute("aria-expanded")).toBe("false");
      act(() => open.click());
      expect(open.getAttribute("aria-expanded")).toBe("true");
      expect(view.querySelector("[data-step-explanation]")!.textContent).toContain("Ogledno objašnjenje");
      expect(view.querySelector("fieldset")!.textContent).not.toContain("Ogledno objašnjenje");
      act(() => field.click());
      expect(view.querySelector("[data-hidden-count]")!.textContent).toBe("");
      expect(list).toHaveBeenCalledExactlyOnceWith(DOC, "withRevisionTypes");
      expect(fetch).toHaveBeenCalledTimes(requests);
    } finally {
      list.mockRestore();
    }
  });

  it.each(["teacher", "student"] as const)("%s: keeps the evidence for receipt on its own segment while filtering", async role => {
    serveV4(SESSIONS, v4, { arrivals: {
      [v4.hashes[0]!]: { receivedAt: "2026-10-14T09:41:00.000Z", late: false },
      [v4.hashes[1]!]: { receivedAt: "2026-10-15T08:30:00.000Z", late: false },
    } });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLButtonElement>('[data-session-panel] [aria-controls="rp-details"]')!.click());
    const view = host.querySelector("[data-explore]")!;
    const select = view.querySelector<HTMLSelectElement>('[aria-label="Filtriraj po sesiji"]')!;
    const choose = (session: string) => act(() => {
      select.value = session;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const current = () => view.querySelector("[data-moment-sources]")!;
    const requests = vi.mocked(fetch).mock.calls.length;
    choose("2");
    act(() => current().querySelector("summary")!.click());
    expect(current().textContent).toContain("Izvori uz promjenu 3");
    expect(current().textContent).toContain("Potkrepa primitka: poslužitelj je zabilježio primitak odsječka 2");
    expect(current().textContent).toContain("autorstvo ni namjera");
    expect(current().textContent).toContain("prvi korak ove prikazane promjene");
    choose("1");
    expect(current().textContent).toContain("Potkrepa primitka: poslužitelj je zabilježio primitak odsječka 1");
    expect(current().textContent).not.toContain("primitak odsječka 2");
    expect(fetch).toHaveBeenCalledTimes(requests);
  });

  it.each(["teacher", "student"] as const)("%s: limits paragraph references to the displayed revision", async role => {
    const record = await buildRecordV4([
      [typeAtV4(1, "Trg"), state => state.tr.setDocAttribute("sources", [V3_SOURCE])],
      [state => state.tr.insert(4, state.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "7" })),
        state => state.tr.insert(5, state.schema.nodes.footnote!.create({ text: "More" }))],
    ]);
    serveV4(SESSIONS, record);
    const list = vi.spyOn(commentPort, "listComments").mockResolvedValue({
      kind: "ok", threads: [1, 2].map(revision => ({
        id: String(revision), revision, number: revision, state: "open",
        anchor: { nodeId: REVISION_ZERO_NODE_ID, quote: "Trg", prefix: "", suffix: "", startHint: 0, endHint: 3 },
        comments: [{ id: String(revision), body: "Tekst komentara", isOwn: false, role: "teacher", createdWindow: "2026-10-15T08:30:00.000Z", deletedWindow: null }],
      })),
    });
    onTestFinished(() => { list.mockRestore(); });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const calls = list.mock.calls.length;
    const open = () => {
      act(() => host.querySelector<HTMLElement>("[data-rp-window] [data-open-paragraph]")!.click());
      return host.querySelector("#rp-paragraph")!.textContent;
    };
    const previous = () => {
      act(() => host.querySelector<HTMLButtonElement>("#rp-paragraph button.q")!.click());
      act(() => host.querySelector<HTMLButtonElement>(`[data-rp-window] button[aria-label="${m.stepBack}"]`)!.click());
      return open();
    };
    const text = open();
    expect(text).toContain(V3_SOURCE.title);
    expect(text).toContain("More");
    expect(text).toContain("Komentar broj 2");
    expect(text).not.toContain("Komentar broj 1");
    expect(text).not.toContain("Tekst komentara");
    expect(text).toContain("Verzija rada: 2.");
    const middle = previous();
    expect(middle).toContain("nije potvrđen broj verzije");
    expect(middle).not.toContain("Komentar broj");
    const earlier = previous();
    expect(earlier).toContain("Verzija rada: 1.");
    expect(earlier).toContain("Komentar broj 1");
    expect(earlier).not.toContain("Komentar broj 2");
    expect(earlier).not.toContain(V3_SOURCE.title);
    expect(list).toHaveBeenCalledTimes(calls);
  });

  it.each(["teacher", "student"] as const)("%s: keeps an unavailable comment read distinct from an unverified revision", async role => {
    serveV4(SESSIONS);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLElement>("[data-rp-window] [data-open-paragraph]")!.click());
    const text = host.querySelector("#rp-paragraph")!.textContent;
    expect(text).toContain("Verzija rada: 2.");
    expect(text).toContain("Komentari za ovu verziju nisu dostupni");
    expect(text).not.toContain("Komentar broj");
  });

  it.each(["teacher", "student"].flatMap(role => [
    { role, broken: 1, line: "Primljeni zapis potpun je do 14. listopada 2026. u 11:41." },
    // Nothing received before the break can be named, so only the last receipt is said.
    { role, broken: 0, line: "Poslužitelj je primio zapis do 15. listopada 2026. u 10:30." },
  ]))("$role: says no later completeness than the last receipt before a break at segment $broken (R-132)", async ({ role, broken, line }) => {
    serveV4(SESSIONS, v4, {
      arrivals: {
        [v4.hashes[0]!]: { receivedAt: "2026-10-14T09:41:00.000Z", late: false },
        [v4.hashes[1]!]: { receivedAt: "2026-10-15T08:30:00.000Z", late: false },
      },
      stepsNotReceived: { [v4.hashes[broken]!]: { statedBy: "client" } },
    });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const limits = host.querySelector("[data-record-limits]")!.textContent;
    expect(limits).toContain(line);
    expect(limits).not.toContain("Primljeni zapis potpun je do 15. listopada 2026. u 10:30.");
    if (broken === 0) expect(limits).not.toContain("Primljeni zapis potpun je do");
  });

  it.each(["teacher", "student"] as const)("%s: avoids paragraph revision labels across a missing-step report", async role => {
    serveV4(SESSIONS, v4, { stepsNotReceived: { [v4.hashes[0]!]: { statedBy: "client" } } });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLElement>("[data-rp-window] [data-open-paragraph]")!.click());
    const text = host.querySelector("#rp-paragraph")!.textContent;
    expect(text).toContain("nije potvrđen broj verzije");
    expect(text).not.toContain("Verzija rada:");
    expect(text).not.toContain("Komentar broj");
  });

  it.each(["teacher", "student"] as const)("%s: filters individual changes by overlapping layers and restores the previous view", async role => {
    const record = await buildRecordV4([
      [state => state.tr.setDocAttribute("sources", [V3_SOURCE])],
      [typeAtV4(1, "A"), state => state.tr.insert(2, state.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "7" })), typeAtV4(3, "B")],
    ]);
    serveV4(SESSIONS, record);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    act(() => host.querySelector<HTMLButtonElement>('[data-session-panel] [aria-controls="rp-details"]')!.click());
    const view = host.querySelector("[data-explore]")!;
    const count = view.querySelector("[data-hidden-count]")!;
    const reasons = () => [...count.querySelectorAll("li")].map(li => li.textContent);
    const toggle = (name: string) => act(() => [...view.querySelectorAll("label")].find(label => label.textContent!.startsWith(`${name} (`))!.click());
    const button = (name: string) => [...view.querySelectorAll("button")].find(item => item.textContent === name)!;
    act(() => view.querySelector("summary")!.click());
    const requests = vi.mocked(fetch).mock.calls.length;
    expect(count.textContent).toBe("");
    toggle("Promjene broja navoda");
    const sources = view.querySelector("[data-moment-sources]")!;
    expect(sources.textContent).toContain("Podatak o primitku odsječka s prvim korakom nije dostupan.");
    expect(sources.textContent).not.toContain("Potkrepa primitka");
    expect(reasons()).toEqual(["Bez sloja „Promjene broja navoda”: 3"]);
    expect(view.querySelectorAll('[aria-label="Rezultati pretrage"] button')).toHaveLength(1);
    expect(view.querySelector('[aria-live="polite"]:not([data-hidden-count])')!.textContent).toContain("promjena 3");
    toggle("Dodavanje, brisanje ili zamjena sadržaja");
    expect(count.querySelector("p")!.textContent).toBe("Promjene: prikazano 1 od 4, nije prikazano 3.");
    expect(reasons()).toHaveLength(2);
    toggle("Dodavanje, uklanjanje ili poredak izvora");
    expect(count.querySelector("p")!.textContent).toBe("Promjene: prikazano 0 od 4, nije prikazano 4.");
    expect(button("Prikaži sve promjene")).toBeDefined();
    act(() => button("Prethodni pogled").click());
    expect(reasons()).toHaveLength(2);
    act(() => button("Sljedeći pogled").click());
    expect(reasons()).toHaveLength(3);
    act(() => button("Prikaži sve promjene").click());
    expect(count.textContent).toBe("");
    expect(view.querySelectorAll("input:checked")).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(requests);
  });

  it.each(["teacher", "student"] as const)("%s: keeps overlapping restore, suggestion and resolution explanations through the real reader", async (role) => {
    const record = await buildRecordV4([
      [typeAtV4(1, "Prva rečenica.")],
      [typeAtV4(1, "Nova "), typeAtV4(1, "Ogledna ")],
      [{ source: "unattributed", edit: (state) => state.tr.delete(1, state.doc.content.size - 1).insertText("Prva rečenica.", 1) }],
    ]);
    const anchor = { nodeId: REVISION_ZERO_NODE_ID, quote: "Prva", prefix: "", suffix: " rečenica.", startHint: 0, endHint: 4 };
    serveV4([], record, {
      restores: { [record.hashes[2]!]: { kind: "restore", revision: 3, restoredFromRevision: 1 } },
      suggestions: {
        [record.hashes[1]!]: { kind: "accepted_suggestion", beforeRevision: 1, authorRole: "teacher", suggestionId: "00000000-0000-4000-8000-000000000001", anchor },
        [record.hashes[2]!]: { kind: "accepted_suggestion", beforeRevision: 2, authorRole: "teacher", suggestionId: "00000000-0000-4000-8000-000000000002", anchor },
      },
      resolutions: { [record.hashes[2]!]: { kind: "keep_local", conflictBaseRevision: 1 } },
    });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
    const last = win.querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!;
    act(() => last.click());
    expect(win.querySelector("[role=document]")!.textContent).toBe("Prva rečenica.");
    const combined = "Vraćena verzija 1 kao verzija 3; Prihvaćen prijedlog nastavnika";
    expect(win.querySelector("[data-rp-mobile-row]")!.textContent).toContain(combined);
    for (const [label, expected] of [[rail.legendRestore, 2], [rail.legendSuggestion, 4]] as const) {
      // The rail with its marks stands on the page, under the window.
      const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent === label)!;
      act(() => button.click());
      expect(host.querySelectorAll('[data-picker="legend"] button')).toHaveLength(expected);
      act(() => button.click());
    }
    const back = win.querySelector<HTMLButtonElement>(`button[aria-label="${m.stepBack}"]`)!;
    act(() => back.click());
    expect(win.querySelector("[data-replay-resolution]")!.textContent).toContain(messagesHr.replay.resolutionText);
    expect(win.querySelector("[data-rp-mobile-row]")!.textContent).toContain(combined);
    act(() => last.click());
    expect(win.querySelector("[data-replay-resolution]")).toBeNull();
    const first = win.querySelector<HTMLButtonElement>(`button[aria-label="${m.first}"]`)!;
    act(() => first.click());
    expect(win.querySelector("[data-rp-mobile-row]")!.textContent).not.toContain("prijedlog");
    expect(win.querySelector("[data-rp-mobile-row]")!.textContent).not.toContain("Vraćena verzija");
  });

  it.each(["teacher", "student"] as const)("%s: keeps the wider context but separates an interruption reported by the browser", async (role) => {
    const record = await buildRecordV4([
      [typeAtV4(1, "Prva.")],
      [{ source: "unattributed", edit: (state) => state.tr.insertText(" Druga.", state.doc.content.size - 1) }],
    ]);
    for (const reported of [false, true]) {
      const marks = reported ? { stepsNotReceived: { [record.hashes[1]!]: { statedBy: "client" as const } } } : {};
      serveV4(SESSIONS, record, marks);
      const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
      act(() => host.querySelector<HTMLButtonElement>('button[aria-controls="rp-details"]')!.click());
      const limits = host.querySelector("#rp-around-note")!.textContent ?? "";
      expect(limits).toContain(momentMessages.scope);
      expect(limits.includes(momentMessages.reported([2]))).toBe(reported);
      expect(limits.includes(momentMessages.interrupted)).toBe(reported);
      expect(limits.includes(momentMessages.noContinuation)).toBe(reported);
      const next = host.querySelector<HTMLButtonElement>('ol[aria-describedby="rp-around-note"] button')!;
      act(() => next.click());
      expect(document.activeElement?.textContent).toBe(`${momentMessages.current}, 2`);
      expect(host.querySelector("#rp-around-note")?.textContent).toContain(reported ? momentMessages.reportedHere : momentMessages.noContinuation);
      act(() => root!.unmount());
    }
  });

  it.each(["teacher", "student"] as const)("%s: says at its own change that steps before it were not received, and nowhere without the mark", async (role) => {
    const record = await buildRecordV4([
      [typeAtV4(1, "Prva rečenica.")],
      [{ source: "unattributed", edit: (state) => state.tr.insertText(" Druga rečenica.", state.doc.content.size - 1) }],
      [typeAtV4(1, "Treća. ")],
    ]);
    const read = async (marks: Pick<ReplayRecord, "stepsNotReceived">) => {
      serveV4([], record, marks);
      const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
      const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
      const press = (label: string) => act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
      const note = () => win.querySelector("[data-replay-steps-not-received]");
      press(m.last);
      const after = note();
      press(m.stepBack);
      const at = note()?.textContent ?? null;
      press(m.stepBack);
      const before = note();
      act(() => root!.unmount());
      return { after, at, before };
    };
    expect(await read({ stepsNotReceived: { [record.hashes[1]!]: { statedBy: "client" } } })).toEqual({ after: null, before: null,
      at: "Praznina u zapisuDio koraka pisanja prije promjene 2 nije zaprimljen.Tako je javio preglednik pri slanju. Uzrok nepoznat." });
    expect(await read({})).toEqual({ after: null, at: null, before: null });
  });

  it("labels the current source, paragraph history and dialog by the exact change, including an unclassified restore", async () => {
    Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
    onTestFinished(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
    const append = (value: string): V4Edit => state => state.tr.insertText(value, state.doc.content.size - 1);
    const built = await buildRecordV4([
      [{ source: "unattributed", edit: append("Uvezena rečenica."),
        studioImport: { importId: "00000000-0000-4000-8000-0000000000a1", importManifestSha256: "e".repeat(64) } }],
      [append(" Dodana rečenica.")],
      [{ source: "unattributed", edit: state => state.tr.delete(1 + "Uvezena rečenica.".length, state.doc.content.size - 1) }],
    ]);
    serveV4([{ number: 1, firstIndex: 0, lastIndex: 2, startedAt: "2026-12-09T10:00:00.000Z", endedAt: "2026-12-09T10:02:00.000Z" }], built, {
      restores: { [built.hashes[2]!]: { kind: "restore", revision: 3, restoredFromRevision: 1 } },
    });
    const host = await mount(h(StudentReplay, { documentId: DOC, session: null, target: { kind: "step", index: 1 } }));
    const next = () => act(() => host.querySelector<HTMLButtonElement>(`[data-rp-window] button[aria-label="${m.stepForward}"]`)!.click());
    const status = () => host.querySelector("[data-rp-window] [role=status] b")!.parentElement!.textContent;
    expect(status()).toContain(em.level("imported"));
    next();
    expect(status()).toContain(em.level("observed"));
    next();
    const restored = "Vraćena verzija 1 kao verzija 3";
    expect(status()).toContain(restored);
    expect(status()).not.toContain(messagesHr.summary.evidenceKind);
    const history = [...host.querySelectorAll('ol[aria-labelledby="replay-history"] > li')];
    expect(history).toHaveLength(3);
    expect(history[0]!.textContent).toContain(restored);
    expect(history[0]!.textContent).not.toContain(messagesHr.summary.evidenceKind);
    expect(history[1]!.textContent).toContain(em.level("observed"));
    expect(history[2]!.textContent).toContain(em.level("imported"));

    act(() => host.querySelector<HTMLElement>("[data-rp-window] [data-open-paragraph]")!.click());
    const changes = [...host.querySelectorAll("#rp-paragraph [data-changes] > li")];
    expect(changes).toHaveLength(3);
    const description = changes[0]!.querySelector("button")!.getAttribute("aria-describedby");
    expect(changes[0]!.querySelector(`#${description}`)?.textContent).toBe(em.level("imported"));
    expect(changes[1]!.textContent).toContain(em.level("observed"));
    expect(changes[2]!.textContent).toContain(restored);
    expect(changes[2]!.textContent).not.toContain(messagesHr.summary.evidenceKind);
  });

  it.each(["teacher", "student"] as const)("%s: names an imported paragraph when it appears and separates the assignment of its id", async role => {
    const record = await buildRecordV4([[
      state => state.tr.insertText("U vrtu je stablo.", 1),
      { source: "unattributed", edit: state => state.tr.insert(state.doc.content.size,
        state.schema.node("paragraph", { nodeId: "55555555-2222-4333-8111-000000000033" },
          state.schema.text("Crvene jabuke dozrijevaju u rujnu.", [state.schema.mark("imported")]))) },
      state => state.tr.insert(state.doc.content.size - 1, state.schema.text(" Ubrali smo ih dvadeset.")),
    ]]);
    serveV4([], record);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
    win.querySelector<HTMLElement>("[data-work-scroll]")!.parentElement!.parentElement!.scrollTo = vi.fn();
    const open = [...host.querySelectorAll("button")].find(b => b.textContent === m.popOpen)!;
    act(() => open.click());
    expect(win.hidden).toBe(false);
    const press = (label: string) => act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const row = () => win.querySelector("#rp-tabpanel button[aria-current=step]")?.textContent;
    const status = () => win.querySelector("[role=status] b")!.parentElement!;
    press(m.last);
    expect(row()).not.toContain("uvoza");
    press(m.stepBack);
    expect(row()).toContain("Odlomak dobiva identifikator");
    press(m.stepBack);
    expect(row()).toContain("Tekst s oznakom uvoza");
    expect(status().textContent).toContain("izvor nije opažen");
    expect(status().textContent).toContain("prije uvoza");
    const slider = win.querySelector<HTMLInputElement>("input[type=range][aria-valuetext]")!;
    expect(slider.getAttribute("aria-valuetext")).toContain("tekst s oznakom uvoza");
    act(() => slider.focus());
    expect(document.activeElement).toBe(slider);
    act(() => {
      slider.value = "3";
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(slider.getAttribute("aria-valuetext")).toContain("odlomak dobiva identifikator");
    expect(status().getAttribute("aria-live")).toBe("off");
    expect(status().textContent).not.toContain("Odlomak dobiva identifikator");
  });

  it.each([
    ["teacher", "editor"], ["student", "editor"], ["teacher", "unattributed"], ["student", "unattributed"],
  ] as const)("%s, %s: names an image linked to a table at its own step, including the step that assigns its id", async (role, source) => {
    const tableId = "cccccccc-cccc-4ccc-8ccc-ccccccccccc1";
    const image = {
      nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2", widthPercent: 60, align: "center", landscape: false,
      attachmentId: "ffffffff-ffff-4fff-8fff-ffffffffffff", attachmentSha256: "0".repeat(64),
      chartSource: { kind: "bar", tableId, tableSha256: "a".repeat(64) },
    };
    const record = await buildRecordV4([[
      s => s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({
        nodeId: tableId, rows: [["A", "B"], ["12", "24"]], header: true, stripes: true, landscape: false,
      })),
      { source, edit: s => s.tr.insert(s.doc.content.size, s.schema.nodes.image!.create({ ...image, nodeId: null }))
        .setNodeAttribute(s.doc.content.size, "nodeId", image.nodeId) },
    ], [
      { source, edit: s => s.tr.setNodeMarkup(s.doc.content.size - 1, undefined, { ...image, attachmentSha256: "1".repeat(64) }) },
    ]], { version: 5 });
    serveV4([], record, {}, REVISION_ZERO_V5_JCS);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
    const press = (label: string) => act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const row = () => win.querySelector("#rp-tabpanel button[aria-current=step]")?.textContent;
    const spoken = () => win.querySelector("[role=status] b")!.parentElement!.textContent;
    press(m.last);
    expect(row()).toContain("Promijenjen grafikon");
    expect(spoken()).toContain("Promijenjen grafikon s vezom na tablicu.");
    if (source === "unattributed") expect(spoken()).toContain("izvor nije opažen");
    press(m.stepBack);
    expect(row()).toContain("Dodan grafikon");
    expect(spoken()).toContain("Dodan grafikon s vezom na tablicu.");
    if (source === "unattributed") expect(spoken()).toContain("izvor nije opažen");
    press(m.stepBack);
    expect(row()).not.toContain("slika");
    expect(spoken()).not.toContain("vezom na tablicu");
  });

  it.each(["teacher", "student"] as const)("%s: a work of document v5 plays with its struck text, alignment and list levels", async (role) => {
    const set = (type: string, attrs: object): V4Edit => (state) => state.tr.setNodeMarkup(0, state.schema.nodes[type], { ...state.doc.child(0).attrs, ...attrs });
    const record = await buildRecordV4([[
      typeAtV4(1, "Ogledni odlomak."),
      (state) => state.tr.addMark(1, 8, state.schema.marks.strike!.create()),
      set("paragraph", { align: "right", indent: 2 }),
    ], [(state) => state.tr.setNodeMarkup(0, state.schema.nodes.orderedItem, { nodeId: REVISION_ZERO_NODE_ID, level: 4 })]], { version: 5 });
    serveV4([], record, {}, REVISION_ZERO_V5_JCS);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
    const press = (label: string) => act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const block = () => win.querySelector<HTMLElement>(`[role=document] [data-node-id="${REVISION_ZERO_NODE_ID}"]`)!;
    // `--in` is a part of the 21 cm of the page; one step is 0.635 cm, as in the editor and in the Word file.
    const steps = () => (Number(/\* ([\d.]+)\)$/.exec(block().style.getPropertyValue("--in"))?.[1]) * 21) / 0.635;
    press(m.last);
    expect(block().querySelector("s")!.textContent).toBe("Ogledni");
    expect(block().dataset.level).toBe("4");
    expect(steps()).toBeCloseTo(4, 6);
    press(m.stepBack);
    expect(steps()).toBeCloseTo(2, 6);
    expect([block().style.textAlign, block().dataset.level]).toEqual(["right", undefined]);
    press(m.stepBack);
    expect([block().style.cssText, block().querySelector("s")!.textContent]).toEqual(["text-align: left;", "Ogledni"]);
  });

  it.each(["teacher", "student"] as const)("%s: shows a gap beside a document-level change with no paragraph history", async (role) => {
    // The only readable step changes the bibliography. The next segment starts from a missing checkpoint.
    const record = await buildRecordV4([
      [(state) => state.tr.setDocAttribute("sources", [V3_SOURCE])],
      [typeAtV4(1, "X")],
      [typeAtV4(2, "Y")],
    ]);
    const last = canonicalizeJcs({ ...JSON.parse(record.segments[2]!), predecessorSegmentHash: record.hashes[0] });
    const segmentHash = await sha256WebCrypto(last);
    serveV4(SESSIONS, { ...record, segments: [record.segments[0]!, last], hashes: [record.hashes[0]!, segmentHash], head: { segmentCount: 2, segmentHash } });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    const card = host.querySelector("[data-replay-contents]")!;
    expect(card.querySelector("summary")!.textContent).toContain("Događaji s koracima: 1. Praznine: 1");
    expect(card.textContent).toContain("Reprodukcija staje na prekidu.");
    expect(card.textContent).toContain("Uzrok prekida nije poznat.");
    expect(host.querySelector("#replay-gaps")).not.toBeNull();
    act(() => host.querySelector<HTMLButtonElement>('button[aria-controls="rp-details"]')!.click());
    const limits = host.querySelector("#rp-around-note")!.textContent;
    expect(limits).toContain(momentMessages.interrupted);
    expect(limits).toContain(momentMessages.noContinuation);
    const around = host.querySelectorAll('ol[aria-labelledby="rp-around-title"] > li');
    expect([...around].map(row => row.textContent)).toEqual([
      momentMessages.start, `${momentMessages.current}, 1`, `${momentMessages.gap(1)}. ${m.gapCause}`, momentMessages.end,
    ]);
  });

  it("teacher: plays the whole v4 work and lists its writing sessions", async () => {
    const replayed = serveV4(SESSIONS);
    const host = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    const text = host.textContent ?? "";
    expect(replayed).toEqual([0, 1]);
    expect(text).not.toContain(m.error);
    expect(text).toContain(m.introSessions);
    expect(host.querySelector("[data-replay-boundary]")?.textContent).toBe(m.checkedThrough(3));
    expect(host.querySelector("nav a[aria-current=page]")?.textContent).toBe(m.title);
    expect(host.querySelector("nav a:nth-child(2)")?.getAttribute("href")).toBe("/nastavnik/rad/x?prikaz=mentorski&alat=kriteriji");
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-label")).toBe(m.play);
    expect(text).toContain("Sintetična rečenica.");
    expect(text).toContain("Druga rečenica.");
    const sessions = host.querySelector("#replay-sessions")!.closest("section")!.textContent!;
    expect(sessions).toContain("Sesija 1: 14. 10. 2026., oko 41 min");
    expect(sessions).toContain("Sesija 2: 15. 10. 2026., oko 28 min");
  });

  it.each(["teacher", "student"] as const)("%s: uses the same faculty threshold, read under the session's rule", async (role) => {
    serveV4(SESSIONS);
    summaryRead.fetch.mockResolvedValue({ kind: "ok", summary: { pastes: { listedAboveCharacters: 150 } } });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
    await vi.waitFor(() => expect(host.querySelector("[data-key=paste-big]")?.textContent).toContain(m.lanesPastedBig(150)));
    expect(summaryRead.fetch).toHaveBeenCalledTimes(1);
    const [documentId, current] = summaryRead.fetch.mock.calls[0] as [string, () => boolean];
    expect(documentId).toBe(DOC);
    expect(current()).toBe(true);
  });

  for (const role of ["teacher", "student"] as const) for (const row of [1, 2]) {
    it(`${role}: shows row ${row + 1} for the current cell without interpreting its text`, async () => {
      Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
      onTestFinished(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
      const table = (size: number, changed: boolean): V4Edit => s => s.tr.replaceWith(s.doc.content.size - size,
        s.doc.content.size, s.schema.nodes.table!.create({
          nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", header: true, stripes: false, landscape: false,
          rows: [["A", "B"], ...[1, 2].map(n => ["x", changed && n === row ? "<b>y</b>" : "x"])],
        }));
      serveV4(SESSIONS, await buildRecordV4([[table(0, false)], [table(1, true)]]));
      const props = { documentId: DOC, session: null, target: { kind: "step", index: 2 } as const };
      const host = await mount(role === "teacher" ? h(ReplayPage, { ...props, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, props));
      const click = (name: string) => act(() => host.querySelector<HTMLButtonElement>(`[data-rp-window] button[aria-label="${name}"]`)!.click());
      click(m.last);
      const drawer = host.querySelector("[data-rp-drawer]")!;
      const summary = [...drawer.querySelectorAll("summary")].find(el => el.textContent?.startsWith("Tablica, redak"));
      expect(summary?.textContent).toBe(`Tablica, redak ${row + 1}, stupac 2`);
      expect([...summary!.parentElement!.querySelectorAll("dd")].map(el => el.textContent)).toEqual(["x", "<b>y</b>"]);
      expect(summary!.parentElement!.querySelector("b")).toBeNull();
      click(m.stepBack);
      expect(host.querySelector("[data-rp-drawer]")?.textContent).not.toContain("Tablica, redak");
    });
  }

  for (const role of ["teacher", "student"] as const) for (const kind of ["formula", "inlineFormula"] as const) {
    it(`${role}: shows literal LaTeX before and after each ${kind} edit, including removal`, async () => {
      Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
      onTestFinished(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
      const first = "x^{2}", last = String.raw`\frac{x}{2}`;
      const pos = kind === "formula" ? 2 : 1;
      const write = (tex: string, length: number): V4Edit => state => state.tr.replaceWith(pos, pos + length,
        state.schema.nodes[kind]!.create(kind === "formula" ? { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", tex } : { tex }));
      const remove: V4Edit = state => state.tr.delete(pos, pos + 1);
      serveV4(SESSIONS, await buildRecordV4([[write(first, 0)], [write(last, 1), remove]]));
      const props = { documentId: DOC, session: null, target: { kind: "step", index: 3 } as const };
      const host = await mount(role === "teacher" ? h(ReplayPage, { ...props, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, props));
      const click = (name: string) => act(() => host.querySelector<HTMLButtonElement>(`[data-rp-window] button[aria-label="${name}"]`)!.click());
      const states = () => [...host.querySelectorAll("[data-rp-drawer] details dd")].map(side =>
        [...side.querySelectorAll("code")].map(code => code.textContent));
      click(m.last);
      expect(states()).toEqual([[last], []]);
      click(m.stepBack);
      expect(states()).toEqual([[first], [last]]);
      click(m.stepBack);
      expect(states()).toEqual([[], [first]]);
    });
  }

  it.each(["teacher", "student"] as const)("%s: reads both formula states from the selected sessions", async role => {
    Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
    onTestFinished(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
    const set = (tex: string): V4Edit => state => state.tr.replaceWith(2, state.doc.content.size,
      state.schema.nodes.formula!.create({ nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", tex }));
    serveV4(SESSIONS, await buildRecordV4([[set("x")], [set("x+1")]]));
    const props = { documentId: DOC, session: null, target: { kind: "step", index: 2 } as const };
    const host = await mount(role === "teacher" ? h(ReplayPage, { ...props, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, props));
    act(() => host.querySelector<HTMLButtonElement>(`[data-rp-window] button[aria-label="${m.barCompareLabel}"]`)!.click());
    const controls = host.querySelector<HTMLElement>(`[data-rp-window] [aria-label="${cm.label}"]`)!;
    const [first, second] = controls.querySelectorAll("select");
    const choose = (select: HTMLSelectElement, value: string) => act(() => {
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    choose(first!, "1");
    choose(second!, "2");
    const summary = controls.querySelector("summary")!;
    expect(summary.textContent).toBe(cm.formulaChanges);
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    act(() => summary.click());
    // jsdom does not consistently focus a native summary. Preserve its native tab order.
    const active = vi.spyOn(document, "activeElement", "get").mockReturnValue(summary);
    try { act(() => { summary.dispatchEvent(tab); }); } finally { active.mockRestore(); }
    expect(tab.defaultPrevented).toBe(false);
    expect([...controls.querySelectorAll("code")].map(node => node.textContent)).toEqual(["x", "x+1"]);
    choose(first!, "2");
    expect(controls.querySelector("details")).toBeNull();
  });

  it.each([
    ["teacher", true], ["student", true], ["teacher", false], ["student", false],
  ] as const)("%s: compares the state before the next session (resumed: %s)", async (role, resumed) => {
    Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
    onTestFinished(() => { delete (Element.prototype as { scrollTo?: unknown }).scrollTo; });
    if (!resumed) {
      serveV4(SESSIONS, await buildRecordV4([[typeAtV4(1, "AB")], [typeAtV4(3, "C")]]));
    } else {
      // Omit the middle segment. The second session resumes from the document with B already in it.
      const record = await buildRecordV4([[typeAtV4(1, "A")], [typeAtV4(2, "B")], [typeAtV4(3, "C")]]);
      const resume = tiptapToCanonicalV4(record.ends[1]!.toJSON());
      if (!resume.ok) throw new Error("Invalid checkpoint");
      const checkpoint = canonicalizeJcs(resume.doc);
      const last = canonicalizeJcs({ ...JSON.parse(record.segments[2]!), predecessorSegmentHash: record.hashes[0] });
      const segmentHash = await sha256WebCrypto(last);
      serveV4(SESSIONS, {
        ...record, segments: [record.segments[0]!, last], hashes: [record.hashes[0]!, segmentHash], head: { segmentCount: 2, segmentHash },
      }, {}, V4_START_JCS, { [await sha256WebCrypto(checkpoint)]: checkpoint });
    }
    const props = { documentId: DOC, session: null, target: { kind: "step", index: 2 } as const };
    const host = await mount(role === "teacher" ? h(ReplayPage, { ...props, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, props));
    const pop = host.querySelector<HTMLElement>("[data-rp-window]")!;
    const press = (label: string) => act(() => pop.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    press(m.barCompareLabel);
    const controls = pop.querySelector<HTMLElement>(`[aria-label="${cm.label}"]`)!;
    const [first, second] = controls.querySelectorAll("select");
    const pin = (value: string) => act(() => {
      first!.value = value;
      first!.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const right = () => [...pop.querySelectorAll('[role="document"]')].at(-1)?.textContent;
    pin("1");
    expect(second!.value).toBe("2");
    expect(controls.textContent?.includes(cm.gap)).toBe(resumed);
    press(pm.beforeLabel);
    expect(right()).toContain("AB");
    expect(right()).not.toContain("ABC");
    expect(second!.value).toBe(resumed ? "" : "1");
    expect(controls.textContent?.includes(cm.explanation)).toBe(!resumed);
    if (resumed) expect(second!.selectedOptions[0]!.textContent).toBe("Prije promjene 2");
    else expect(controls.textContent).toContain(cm.same);
    expect(controls.textContent?.includes(cm.gap)).toBe(resumed);
    pin("2");
    expect(controls.textContent).not.toContain(cm.gap);
    expect(controls.textContent).toContain(cm.firstLater);
    press(pm.afterLabel);
    expect(right()).toContain("ABC");
    expect(second!.value).toBe("2");
    expect(controls.textContent).toContain(cm.same);
  });

  it("teacher: with no summary read the replay still plays and no paste is set apart as large", async () => {
    serveV4(SESSIONS);
    const host = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    await vi.waitFor(() => expect(summaryRead.fetch).toHaveBeenCalledTimes(1));
    await act(async () => { await Promise.resolve(); });
    expect(host.textContent).toContain("Druga rečenica.");
    expect(host.querySelector("[data-key=paste-big]")).toBeNull();
  });

  it("teacher: the summary is read once for the work, only when the replay is read, also after a retry", async () => {
    serveV4(SESSIONS);
    const served = globalThis.fetch;
    let failed = false;
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (!failed) { failed = true; return new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }); }
      return served(input, init);
    }));
    summaryRead.fetch.mockResolvedValue({ kind: "ok", summary: { pastes: { listedAboveCharacters: 150 } } });
    const host = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    // R-203: the same words as for the student.
    expect(host.textContent).toContain(messagesHr.replay.unavailable);
    expect(summaryRead.fetch).not.toHaveBeenCalled();
    const retry = [...host.querySelectorAll("button")].find((b) => b.textContent === m.retry)!;
    await act(async () => { retry.click(); });
    await vi.waitFor(() => expect(host.querySelector("[data-key=paste-big]")?.textContent).toContain(m.lanesPastedBig(150)));
    // Rendering again (playing, moving the slider) reads nothing more.
    await act(async () => { host.querySelector<HTMLButtonElement>("button[data-play]")!.click(); });
    await act(async () => { host.querySelector<HTMLButtonElement>("button[data-play]")!.click(); });
    expect(summaryRead.fetch).toHaveBeenCalledTimes(1);
  });

  it("student: the student's replay page does not read the summary", async () => {
    serveV4(SESSIONS);
    await mount(h(ReplayView, { documentId: DOC, session: null, student: true }));
    expect(summaryRead.fetch).not.toHaveBeenCalled();
  });

  it("teacher: a v4 record with no sessions still plays, with the intro of no sessions", async () => {
    serveV4([]);
    const host = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    const text = host.textContent ?? "";
    expect(text).not.toContain(m.error);
    expect(text).toContain(m.intro);
    expect(text).toContain("Druga rečenica.");
    expect(host.querySelector("#replay-sessions")).toBeNull();
  });

  it("student: their own v4 work plays to the end, never shown as unavailable", async () => {
    const replayed = serveV4(SESSIONS);
    const host = await mount(h(ReplayView, { documentId: DOC, session: null, student: true }));
    const text = host.textContent ?? "";
    expect(replayed).toEqual([0, 1]);
    expect(text).not.toContain(messagesHr.replay.unavailable);
    expect(text).not.toContain(messagesHr.replay.unavailableStudent);
    expect(text).toContain(messagesHr.replay.purpose);
    expect(text).toContain("Sintetična rečenica.");
    expect(text).toContain("Druga rečenica.");
  });

  it("student: the page shows the teacher's player (REP-1) with the student's own sentences and the same summary read", async () => {
    serveV4(SESSIONS);
    const host = await mount(h(StudentReplay, { documentId: DOC, session: null }));
    const text = host.textContent ?? "";
    await vi.waitFor(() => expect(summaryRead.fetch).toHaveBeenCalledTimes(1));
    expect(text).toContain(messagesHr.replay.intro);
    expect(host.querySelector("[data-replay-boundary]")?.textContent).toBe(m.checkedThrough(3));
    expect(text).toContain(messagesHr.replay.purpose);
    expect(text).toContain(messagesHr.replay.foot);
    // R-32: what the record does not see, once below the story and closed until asked for.
    const limits = host.querySelector<HTMLDetailsElement>("details[data-record-limits]")!;
    expect(limits.open).toBe(false);
    expect(host.querySelectorAll("details[data-record-limits]")).toHaveLength(1);
    expect(limits.previousElementSibling?.hasAttribute("data-replay-story")).toBe(true);
    for (const item of [...recordLimitsMessages.notSeenItems, ...recordLimitsMessages.notShownItems]) expect(limits.textContent).toContain(item);
    // The same deck: the play button, the transport, one speed chip and the switch.
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-label")).toBe(m.play);
    for (const label of [m.first, m.stepBack, m.stepForward, m.last]) expect(host.querySelector(`button[aria-label="${label}"]`)).not.toBeNull();
    expect(barSpeed(host)).toBe("2×");
    const more = openMore(host);
    expect([...more.querySelector("select")!.options].map((o) => o.value)).toEqual(["0.5", "1", "2", "4", "8", "16", "32", "64", "128"]);
    expect(rowButton(more, m.restart)).not.toBeNull();
    closeSettings(more);
    const settings = openSettings(host);
    expect(switchOf(settings, m.pauseAtMarks)).not.toBeNull();
    closeSettings(settings);
    expect(host.querySelector("#replay-sessions")).not.toBeNull();
  });

  it.each(["student", "teacher"] as const)("%s: keeps source changes after a gap and a report separate from the printed selection", async role => {
    const data = await buildRecordV4([[typeAtV4(1, "Trg")], [typeAtV4(4, " more")], [
      typeAtV4(9, " slap"), s => s.tr.setDocAttribute("sources", [V3_SOURCE]),
      s => s.tr.insert(14, s.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "7" })),
    ]]);
    const resume = tiptapToCanonicalV4(data.ends[1]!.toJSON());
    if (!resume.ok) throw new Error("resume");
    const checkpoint = canonicalizeJcs(resume.doc);
    const last = canonicalizeJcs({ ...JSON.parse(data.segments[2]!), predecessorSegmentHash: data.hashes[0] });
    const segmentHash = await sha256WebCrypto(last);
    serveV4(SESSIONS, {
      ...data, segments: [data.segments[0]!, last], hashes: [data.hashes[0]!, segmentHash], head: { segmentCount: 2, segmentHash },
    }, { stepsNotReceived: { [segmentHash]: { statedBy: "client" } } }, V4_START_JCS, { [await sha256WebCrypto(checkpoint)]: checkpoint });
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" })
      : h(StudentReplay, { documentId: DOC, session: null }));
    const story = host.querySelector<HTMLDetailsElement>("[data-replay-story]")!;
    const expand = async (node: HTMLDetailsElement) => { await act(async () => { node.open = true; node.dispatchEvent(new Event("toggle")); }); };
    await expand(story);
    const events = story.querySelector<HTMLDetailsElement>("[data-story-events]")!;
    await expand(events);
    const rows = events.querySelectorAll("li");
    expect([...rows].map(row => !!row.querySelector("button"))).toEqual([false, false, true, true]);
    expect(rows[1]!.textContent).toContain("nije zaprimljen");
    expect(rows[2]!.textContent).toContain("Izvor 1, dodan, promjena 3");
    expect(rows[3]!.textContent).toContain("Izvor 1, navod, promjena 4");
    expect(rows[3]!.textContent).toContain("prije promjene 0, poslije 1");
    vi.stubGlobal("print", vi.fn());
    const click = (name: string) => act(() => [...story.querySelectorAll("button")].find(b => b.textContent === name)!.click());
    click(storyMessages.print);
    const paper = () => document.querySelector("[data-story-paper]");
    expect(paper()).not.toBeNull();
    expect(paper()!.textContent).not.toContain("Izvor 1, navod");
    click(storyMessages.printPart);
    expect(paper()).toBeNull();
    expect(story.querySelector("[data-story-events]")).toBeNull();
  });

  it.each(["student", "teacher"] as const)("%s: reads and prints the evidence of each row by day (R-23, R-61)", async role => {
    serveV4(SESSIONS);
    const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" })
      : h(StudentReplay, { documentId: DOC, session: null, title: "Ogledni rad" }));
    const story = host.querySelector<HTMLDetailsElement>("details[data-replay-story]")!;
    const toggle = async (details: HTMLDetailsElement) => { await act(async () => { details.open = true; details.dispatchEvent(new Event("toggle")); }); };
    expect(story.querySelector("table")).toBeNull();
    await toggle(story);
    const days = [...story.querySelectorAll("details")].filter(day => !day.querySelector("#rp-timeline"));
    expect(story.querySelector("#rp-timeline")).not.toBeNull();
    expect(days.map((day) => day.querySelector("summary")!.textContent)).toEqual(["14. 10. 2026.: 2 promjene (upisano 2)", "15. 10. 2026.: 1 promjena (upisano 1)"]);
    await toggle(days[0]!);
    expect([...days[0]!.querySelectorAll("tbody tr")].map((row) => row.textContent)).toEqual(["1 do 2Upisano u Ducturi Vrsta dokaza: opaženo.Odlomak\u00a01Dodano: Sintetična rečenica."]);
    expect(days[1]!.querySelector("table")).toBeNull();

    const print = vi.fn();
    vi.stubGlobal("print", print);
    await act(async () => { [...story.querySelectorAll("button")].find((b) => b.textContent === storyMessages.print)!.click(); });
    const paper = document.querySelector("body > [data-story-paper]")!;
    expect(print).toHaveBeenCalledTimes(1);
    expect(paper.querySelectorAll("table")).toHaveLength(2);
    if (role === "student") expect(paper.textContent).toContain("Ogledni rad");
    expect([...paper.querySelectorAll("tbody td:first-of-type")].map(cell => cell.textContent)).toEqual(Array(2).fill("Upisano u Ducturi Vrsta dokaza: opaženo."));
    expect(paper.querySelector<HTMLDetailsElement>("details[data-record-limits]")!.open).toBe(true);
    await act(async () => { window.dispatchEvent(new Event("afterprint")); });
    expect(document.querySelector("[data-story-paper]")).toBeNull();
  });

  it("student and teacher start at the same speed", async () => {
    serveV4(SESSIONS);
    const teacher = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    const teacherSpeed = barSpeed(teacher);
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const student = await mount(h(StudentReplay, { documentId: DOC, session: null }));
    expect(barSpeed(student)).toBe(teacherSpeed);
  });

  it("student and teacher share the stored choice, text and controls", async () => {
    serveV4(SESSIONS);
    window.localStorage.setItem(DISPLAY_KEY, JSON.stringify({ zoom: 1.15, tint: false }));
    const teacher = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    const teacherWindow = teacher.querySelector<HTMLElement>("[data-rp-window]")!;
    const controls = [...teacherWindow.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent);
    const text = teacherWindow.querySelector("[role=document]")!.textContent;
    const look = (within: HTMLElement) => [within.dataset.tint, within.querySelector<HTMLElement>("[style*='--tz']")!.style.getPropertyValue("--tz")];
    expect(look(teacherWindow)).toEqual([undefined, "1.15"]);
    act(() => root?.unmount()); root = null; document.body.innerHTML = "";
    const student = await mount(h(StudentReplay, { documentId: DOC, session: null, exit: { href: "/student/rad/x", label: messagesHr.replay.backToWork } }));
    const studentWindow = student.querySelector<HTMLElement>("[data-rp-window]")!;
    expect(look(studentWindow)).toEqual([undefined, "1.15"]);
    expect(studentWindow.querySelector("[role=document]")!.textContent).toBe(text);
    expect([...studentWindow.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual(controls);
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_KEY)!)).toEqual({ zoom: 1.15, tint: false });
  });

  it("withdraws the preview and work heading when the pinned second request is refused", async () => {
    const pages = serveV4(SESSIONS);
    const serve = globalThis.fetch;
    const middle = (vectors as unknown as { route: string; name: string; response: { body: object } }[])
      .find(v => v.route === "teacher.work.get" && v.name === "middle-work")!.response.body;
    let deny!: () => void;
    const waiting = new Promise<void>(resolve => { deny = resolve; });
    let head: unknown;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.endsWith("/teacher/works/" + DOC)) return Response.json({ ...middle, documentId: DOC, studentName: "Ogledno Ime" });
      const response = await serve(input, init);
      if (url.endsWith("/evidence/replay") && pages.length === 2) {
        head = JSON.parse(String(init?.body)).head;
        await waiting;
        return Response.json({ status: "not_found" }, { status: 404 });
      }
      return response;
    });
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => root!.render(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" })));
    await vi.waitFor(() => expect(host.querySelector("[data-replay-beginning]")?.textContent).toContain("Sintetična"));
    expect(head).toEqual(v4.head);
    await act(async () => { deny(); });
    await vi.waitFor(() => expect(host.textContent).toContain(messagesHr.replay.notFound));
    expect(host.querySelector("[data-replay-beginning], [data-rp-window]")).toBeNull();
    expect(host.textContent).not.toContain("Sintetična");
    expect(host.textContent).not.toContain("Ogledno Ime");
    expect(pages).toEqual([0, 1]);
    expect(summaryRead.fetch).not.toHaveBeenCalled();
  });

  it.each(["teacher", "student", "shared"] as const)("%s drops the checked work across session changes, even on return before 404", async (view) => {
    const pages = serveV4(SESSIONS);
    const page = (tag: string) => {
      const props = { documentId: DOC, session: { tag, at: 1 } };
      if (view === "shared") return h(ReplayView, { ...props, student: true });
      if (view === "student") return h(StudentReplay, { ...props, title: "Ogledni rad", Openings: () => h("p", null, "Ogledna otvaranja") });
      return h(ReplayPage, { ...props, workHref: "/nastavnik/rad/x" });
    };
    const host = await mount(page("first"));
    expect(pages).toEqual([0, 1]);
    expect(host.textContent).toContain("Sintetična");
    if (view === "student") {
      expect(host.textContent).toContain("Ogledni rad");
      expect(host.textContent).toContain("Ogledna otvaranja");
    }
    let deny!: () => void;
    const waiting = new Promise<void>(resolve => { deny = resolve; });
    const replay = vi.fn();
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if ((input instanceof Request ? input.url : String(input)).endsWith("/evidence/replay")) {
        replay();
        await waiting;
      }
      return Response.json({ status: "not_found" }, { status: 404 });
    });
    const expectCleared = () => {
      expect(host.querySelector("[data-replay-beginning], [data-rp-window], [data-replay-story], [data-replay-contents]")).toBeNull();
      expect(host.textContent).not.toMatch(/Sintetična|Ogledni rad|Ogledna otvaranja/);
    };
    for (const tag of ["second", "first"]) {
      await act(async () => root!.render(page(tag)));
      expectCleared();
    }
    await act(async () => { deny(); });
    await vi.waitFor(() => expect(host.textContent).toContain(messagesHr.replay.notFound));
    expect(replay).toHaveBeenCalledTimes(2);
    expectCleared();
  });

  it("reads a fresh student summary for the same document under another session", async () => {
    serveV4(SESSIONS);
    summaryRead.fetch.mockResolvedValueOnce({ kind: "ok", summary: { pastes: { listedAboveCharacters: 150 } } });
    const page = (tag: string) => h(StudentReplay, { documentId: DOC, session: { tag, at: 1 } });
    const host = await mount(page("first"));
    await vi.waitFor(() => expect(host.textContent).toContain(m.lanesPastedBig(150)));
    await act(async () => root!.render(page("second")));
    await vi.waitFor(() => expect(summaryRead.fetch).toHaveBeenCalledTimes(2));
    expect(host.textContent).not.toContain(m.lanesPastedBig(150));
  });

  it("clears the open player when a submitted link in the same session loses work access", async () => {
    const pages = serveV4(SESSIONS);
    const host = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    expect(host.querySelector("[data-rp-window]")).not.toBeNull();
    expect(host.textContent).toContain("Sintetična");
    const path = location.href;
    onTestFinished(() => { history.replaceState(null, "", path); });
    const refused = vi.fn();
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if ((input instanceof Request ? input.url : String(input)).endsWith("/teacher/works/" + DOC)) refused();
      return Response.json({}, { status: 404 });
    });
    await act(async () => {
      history.replaceState(null, "", "?predano=1");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await vi.waitFor(() => expect(host.textContent).toContain(messagesHr.replay.notFound));
    expect(refused).toHaveBeenCalledTimes(1);
    expect(host.querySelector("[data-replay-beginning], [data-rp-window]")).toBeNull();
    expect(host.textContent).not.toContain("Sintetična");
    expect(pages).toEqual([0, 1]);
  });

  it("a record that opens with the students' names says so; any other missing record is not found", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 404, headers: { "content-type": "application/json" } }));
    reads.withheld.mockResolvedValue(true);
    const held = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    expect(held.textContent).toContain(m.withheld);
    expect(held.querySelector("[role=alert]")).toBeNull();
    act(() => root?.unmount()); root = null; document.body.innerHTML = "";
    reads.withheld.mockResolvedValue(false);
    const missing = await mount(h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }));
    expect(missing.textContent).not.toContain(m.withheld);
    expect(missing.textContent).toContain(messagesHr.replay.notFound);
  });
});

// The v5 reader checks plain objects, including the nested chart link. Use the same realm as the replay tests.
describe("the recorded table link of an image", () => {
  const tableId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const table = { type: "table", id: tableId, rows: [["A", "B"], ["12", "24"]], header: true, stripes: true, landscape: false };
  const image = {
    type: "image", id, widthPercent: 60, align: "center", landscape: false,
    attachmentId: "ffffffff-ffff-4fff-8fff-ffffffffffff", attachmentSha256: "0".repeat(64),
    source: "Izvor: izrada autora prema Tablici 1",
  };
  const chartSource = { kind: "line", tableId, tableSha256: "a".repeat(64) };
  const linked = { ...image, chartSource };
  function nodes(...blocks: object[]) {
    const json = canonicalToTiptapV5({ schemaVersion: 5, sources: [], nodes: blocks } as never);
    const state = replayBlocks(json);
    if (!state) throw new Error("Unreadable test document");
    return state;
  }
  const insert: ReplayPlayerChange = { index: 1, source: "editor", kind: "insert", blockIds: [id], segment: 0 };
  const replace: ReplayPlayerChange = { ...insert, kind: "replace" };

  it("draws the linked chart from the table before and after the step that changes a cell, and only then", () => {
    const step: ReplayPlayerChange = { index: 1, source: "editor", kind: "replace", blockIds: [tableId], segment: 0 };
    const rows = (value: string) => ({ ...table, rows: [["Masa", "Sila"], ["Prva", "19,6"], ["Druga", value]] });
    const at = (...charts: object[]) => cellChange(step, nodes(rows("29,2"), ...charts), nodes(rows("39,2"), ...charts), cellBreaks([step], []));
    const changed = at(linked);
    expect(changed).toMatchObject({ row: 3, column: 2, before: "29,2", after: "39,2", charts: { kinds: ["line"], header: true } });
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(h(CellDetails, { change: changed! }));
    const [before, after] = [...page.querySelectorAll("[data-cell-chart='line'] dd")].map(part => part.textContent);
    expect(before).toContain("raspon od 19,6 do 29,2");
    expect(after).toContain("raspon od 19,6 do 39,2");
    expect(page.textContent).toContain("Slika grafikona u radu mijenja se tek kad je student ponovno izradi.");
    expect(at(image)?.charts).toBeUndefined();
    expect(at({ ...linked, chartSource: { ...chartSource, tableId: id } })?.charts).toBeUndefined();
  });

  it("distinguishes a reference from a match, and a missing table from a table with changed data", () => {
    const ordinary = { type: "paragraph", id: tableId, children: [] };
    const missing = chartEvent(insert, nodes(ordinary), nodes(ordinary, linked));
    expect(missing?.detail).toContain("nije dostupna");
    expect(missing?.spoken).toContain(missing!.detail);
    expect(chartEvent(insert, nodes(table), nodes(table, linked))?.detail).toBe("Zapis slike upućuje na tablicu.");
    expect(chartEvent(insert, nodes(table), nodes(table, image))).toBeNull();
  });

  it("does not rename formatting, table edits, a link alone, or a separately labelled change", () => {
    const before = nodes(table, linked);
    expect(chartEvent(replace, before, nodes(table, { ...linked, title: "Novo" }))).toBeNull();
    expect(chartEvent(replace, before, nodes(table, { ...linked, chartSource: { ...chartSource, kind: "bar" } }))).toBeNull();
    expect(chartEvent({ ...replace, blockIds: [tableId] }, before, nodes({ ...table, header: false }, linked))).toBeNull();
    expect(chartEvent({ ...insert, source: "paste" }, nodes(table), before)).toBeNull();
    expect(chartEvent({ ...insert, source: "drop" }, nodes(table), before)).toBeNull();
    expect(chartEvent({ ...insert, studio: "continuation" }, nodes(table), before)).toBeNull();
  });

  it("keeps the original wording when the image or step is ambiguous or a state cannot be read", () => {
    const before = nodes(table);
    const after = nodes(table, linked);
    expect(chartEvent(insert, null, after)).toBeNull();
    expect(chartEvent(insert, before, null)).toBeNull();
    expect(chartEvent(insert, before, [after[0]!, { ...after[1]! }])).toBeNull();
    expect(chartEvent(insert, after, [...after, after[1]!])).toBeNull();
    expect(chartEvent({ ...insert, blockIds: [tableId, id] }, before, after)).toBeNull();
    expect(chartEvent(replace, nodes({ type: "paragraph", id, children: [] }), nodes(linked))).toBeNull();
  });
});

it.each(["student", "teacher"] as const)("%s: reads removed paragraphs across sessions and jumps to the displayed removal step", async role => {
  const append = (nodeId: string, text: string): V4Edit => s => s.tr.insert(s.doc.content.size,
    s.schema.nodes.paragraph!.create({ nodeId }, s.schema.text(text)));
  const drop: V4Edit = s => s.tr.delete(s.doc.firstChild!.nodeSize, s.doc.content.size);
  const old = "<b>Ogledni odlomak</b>   s razmakom.";
  const newer = "Drugi ogledni odlomak.";
  const record = await buildRecordV4([
    [append("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", old), drop],
    [append("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", newer), drop],
  ]);
  serveV4(SESSIONS, record);
  const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) : h(StudentReplay, { documentId: DOC, session: null }));
  const summary = [...host.querySelectorAll("summary")].find(el => el.textContent === "Uklonjeni odlomci iz cijelog rada")!;
  const list = summary.parentElement!;
  expect(list.textContent).not.toContain(old);
  await act(async () => { summary.click(); await new Promise(resolve => setTimeout(resolve, 0)); });
  const rows = [...list.querySelectorAll("ol > li")];
  expect(rows).toHaveLength(2);
  expect(rows[0]!.textContent).toContain(old);
  expect(rows[0]!.querySelector("b")).toBeNull();
  expect(rows[1]!.textContent).toContain(newer);
  expect([...list.querySelectorAll("button")].map(b => b.textContent)).toEqual([
    "Prikaži promjenu 3 u reprodukciji", "Prikaži promjenu 6 u reprodukciji",
  ]);
  act(() => rows[1]!.querySelector("button")!.click());
  expect(host.querySelector<HTMLElement>("[data-rp-window]")!.hidden).toBe(false);
  // The range counts positions from zero, its accessible label names the actual change.
  const range = host.querySelector<HTMLInputElement>("#rp-r")!;
  expect(range.value).toBe("5");
  expect(range.getAttribute("aria-valuetext")).toContain(m.sliderValue(6, 6));
});

it("never opens a removed paragraph without the current read or after revocation", async () => {
  const { segments, head } = await buildRecordV4([[
    s => s.tr.insert(s.doc.content.size, s.schema.nodes.paragraph!.create(
      { nodeId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }, s.schema.text("Ogledni odlomak."))),
    s => s.tr.delete(s.doc.firstChild!.nodeSize, s.doc.content.size),
  ]]);
  const record = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!record.ok) throw new Error(record.reason);
  const onOpen = vi.fn();
  const view = h(RemovedFromWork, { record, shownOf: i => i, onOpen });
  const host = await mount(view);
  expect(host.textContent).toBe("");
  let granted = true;
  const current = () => granted;
  act(() => root!.render(h(StepAccess.Provider, { value: { documentId: DOC, current, own: true } }, view)));
  await act(async () => { host.querySelector("summary")!.click(); await new Promise(resolve => setTimeout(resolve, 0)); });
  expect(host.textContent).toContain("Ogledni odlomak.");
  granted = false;
  act(() => host.querySelector("button")!.click());
  expect(onOpen).not.toHaveBeenCalled();
  expect(host.textContent).toBe("");
});

it.each(["teacher", "student"] as const)("%s reads adjacent paragraph text and opens the exact citation and text steps", async role => {
  const record = await buildRecordV4([[
    s => s.tr.setDocAttribute("sources", [V3_SOURCE]),
    typeAtV4(1, "A"),
    s => s.tr.insert(2, s.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "7" })),
    s => s.tr.insertText("B", 1, 2),
    s => s.tr.replaceWith(2, 3, s.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "8" })),
    s => s.tr.insertText("C", 1, 2),
    s => s.tr.delete(2, 3),
  ]]);
  serveV4([], record);
  const host = await mount(role === "teacher" ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" }) :
    h(StudentReplay, { documentId: DOC, session: null }));
  const win = host.querySelector<HTMLElement>("[data-rp-window]")!;
  win.querySelector<HTMLElement>("[data-work-scroll]")!.parentElement!.parentElement!.scrollTo = vi.fn();
  const open = [...host.querySelectorAll("button")].find(b => b.textContent === m.popOpen)!;
  act(() => open.click());
  expect(win.hidden).toBe(false);
  const press = (label: string) => act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
  press(m.last);
  press(m.stepBack);
  press(m.stepBack);
  const expand = () => {
    act(() => win.querySelector<HTMLElement>("[data-open-paragraph]")!.click());
    const moments = win.querySelector<HTMLElement>("#rp-paragraph [data-paragraph-moments]")!;
    expect(moments.querySelector("select")).toBeNull();
    act(() => moments.querySelector("button")!.click());
    return moments;
  };
  const moments = expand();
  expect([...moments.querySelectorAll("[role=group] p")].map(p => p.textContent)).toEqual([
    "Prethodni tekst Promjena 2A", "Prikazani tekst Promjena 4B", "Sljedeći tekst Promjena 6C",
  ]);
  const row = (area: HTMLElement, label: string) => area.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;
  const citations = row(moments, "Promjene broja navoda");
  const values = (select: HTMLSelectElement) => [...select.options].map(opt => opt.value);
  expect(values(citations)).toEqual(["3", "5", "7"]);
  expect(values(row(moments, "Izmjene teksta"))).toEqual(["4", "6"]);
  const jump = (select: HTMLSelectElement, value: string) => {
    act(() => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
    act(() => select.parentElement!.querySelector("button")!.click());
    expect(win.querySelector("#rp-paragraph")).toBeNull();
    expect(win.querySelector("[role=status] b")!.textContent).toContain(`Promjena ${value} `);
  };
  jump(citations, "3");
  jump(row(expand(), "Izmjene teksta"), "6");
});

it.each(["teacher", "student"] as const)("%s: reads only the text at a checked change, including in the hidden DOM", async role => {
  const scroll = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTo");
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
  onTestFinished(() => {
    if (scroll) Object.defineProperty(Element.prototype, "scrollTo", scroll);
    else delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
  });
  const built = await buildRecordV4([[typeAtV4(1, "Uvod"), typeAtV4(5, " i upit")], [typeAtV4(12, " Riznica")]]);
  const reads = serveV4(SESSIONS, built);
  const host = await mount(role === "teacher"
    ? h(ReplayPage, { documentId: DOC, session: null, workHref: "/nastavnik/rad/x" })
    : h(StudentReplay, { documentId: DOC, session: null, Openings: () => h("p", null, "Naknadno otvaranje") }));
  const open = [...host.querySelectorAll("button")].find(b => b.textContent === m.popOpen)!;
  const press = (label: string) => act(() => host.querySelector<HTMLButtonElement>(`[data-rp-window] button[aria-label="${label}"]`)!.click());
  const read = () => [...host.querySelectorAll("button")].find(b => b.textContent === "Čitaj do ove promjene");
  const place = () => host.querySelector("#rp-r")?.getAttribute("aria-valuetext");
  act(() => open.click());
  press(m.last);
  expect(read()).toBeUndefined();
  press(m.stepBack);
  expect(place()).toContain(m.sliderValue(2, 3));
  expect(document.body.innerHTML).toContain("Riznica");
  const before = vi.mocked(fetch).mock.calls.length;
  act(() => read()!.click());
  expect(host.querySelector("article")?.textContent).toBe("Uvod i upit");
  expect(host.querySelector("dialog h2")?.textContent).toBe("Tekst nakon promjene 2");
  expect(document.body.innerHTML).not.toMatch(/Riznica|Naknadno otvaranje|Promjena 2 od 3/);
  expect(document.body.querySelector("[data-rp-window], [data-explore], [data-session-panel], #rp-r")).toBeNull();
  act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(place()).toContain(m.sliderValue(2, 3));
  expect(read()).toBe(document.activeElement);
  act(() => read()!.click());
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
    expect(document.body.innerHTML).not.toMatch(/Uvod i upit|Riznica/);
  });
  act(() => { window.dispatchEvent(new Event("pageshow")); });
  expect(host.querySelector("article")).toBeNull();
  act(() => [...host.querySelectorAll("button")].find(b => b.textContent === "Natrag na istu promjenu")!.click());
  expect(place()).toContain(m.sliderValue(2, 3));
  expect(fetch).toHaveBeenCalledTimes(before);
  expect(reads).toEqual([0, 1]);
});

it("keeps access history available even when the student has no recorded changes", async () => {
  serveV4([], await buildRecordV4([]));
  const host = await mount(h(StudentReplay, { documentId: DOC, session: null, Openings: () => h("p", null, "Ogledna otvaranja") }));
  expect(host.textContent).toContain("Nema zabilježenih promjena.");
  expect(host.textContent).toContain("Ogledna otvaranja");
  expect(host.textContent).not.toContain("Čitaj do ove promjene");
});
