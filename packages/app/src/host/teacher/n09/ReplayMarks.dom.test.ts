// @vitest-environment jsdom
// ED-REPRODUKCIJA-VIDEO: the marks on the track over the mounted player. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer, type ReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, citeAndFootnote, pasteAt, typeAt, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { kindMessages as km, n09Messages as m } from "./messages.hr";
import { flip } from "./settings.fixture";
import { panelMessages as pm } from "./panel.messages.hr";
import { useSubmissions, type ReadSubmissions, type SubmissionEvent } from "./submissions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

type Player = Extract<ReplayPlayer, { ok: true }>;
let root: Root | null = null;
// ED-REPRODUKCIJA-RED: the bar and the mark's card are in the replay's window, and a key that moves the replay opens it.
// jsdom has neither of the two things the window's sheet asks when it follows the place written at.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const PASTED = "Sintetični zalijepljeni odlomak teksta.";

async function mount(): Promise<HTMLElement> {
  const r = await buildRecordV3([[citeAndFootnote, typeAt(3, "A"), pasteAt(3, PASTED), typeAt(3, "B"), typeAt(3, "C")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player })));
  return host;
}
const press = (el: Element, key: string) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
// Under act a state update renders, and sets the next timer, only when act ends: one tick per act.
const run = async () => { for (let i = 0; i < 40; i++) await act(async () => { await vi.advanceTimersByTimeAsync(200); }); };
const marks = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>(`[aria-label="${m.marksLabel}"] button`)];

describe("N09Player marks", () => {
  it("marks the paste by its change and characters, and seeks to it", async () => {
    const host = await mount();
    const [mark, ...rest] = marks(host);
    expect(rest).toEqual([]);
    const label = mark!.getAttribute("aria-label")!;
    const n = Number(/promjena (\d+)/.exec(label)![1]);
    expect(label).toBe(m.markPaste(n, m.chars([...PASTED].length)));
    // Every mark has the same size, set by the stylesheet: none carries a size of its own, whatever came in at once.
    expect(mark!.style.width).toBe("");
    expect(mark!.style.height).toBe("");
    const total = Number(/od (\d+)/.exec(shown(host)!)![1]);
    press(host.querySelector("[role=group]")!, "Home");
    act(() => mark!.click());
    expect(shown(host)).toBe(m.sliderValue(n, total));
    expect(mark!.getAttribute("aria-current")).toBe("step");
  });

  it("stops playback on the paste, and plays past it when pausing is off", async () => {
    const host = await mount();
    flip(host, m.pauseAtMarks);
    // The frame waited for moves the focus into the window.
    await act(async () => {
      [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === m.popOpen)!.click();
      await new Promise((done) => setTimeout(done, 40));
    });
    const n = Number(/promjena (\d+)/.exec(marks(host)[0]!.getAttribute("aria-label")!)![1]);
    const total = Number(/od (\d+)/.exec(shown(host)!)![1]);
    const region = host.querySelector("[role=group]")!;
    vi.useFakeTimers();
    press(region, "Home");
    press(region, " ");
    await run();
    expect(shown(host)).toBe(m.sliderValue(n, total));
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-label")).toBe(m.play);
    // The prototype's card of the mark: the facts of the paste, and "Nastavi" takes the focus to play on.
    const card = host.querySelector(`[aria-label="${m.panelTitle}"] section`)!;
    expect(card.textContent).toContain(m.eventPaste);
    expect(card.textContent).toContain(m.eventChars(m.chars([...PASTED].length)));
    expect(document.activeElement?.textContent).toBe(m.eventGo);
    // "Nastavi" only plays on: pressed while playing, it does not stop playback.
    act(() => (document.activeElement as HTMLButtonElement).click());
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-pressed")).toBe("true");
    act(() => [...card.querySelectorAll("button")].find((b) => b.textContent === m.eventGo)?.click());
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-pressed")).toBe("true");
    // The card goes once playback moves on; the focus is on the play button, so the keys keep working.
    expect(document.activeElement).toBe(host.querySelector("button[data-play]"));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(host.querySelector(`[aria-label="${m.panelTitle}"] section`)).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button[data-play]"));

    expect(flip(host, m.pauseAtMarks)).toBe(true);
    press(region, "Home");
    press(region, " ");
    await run();
    expect(shown(host)).toBe(m.sliderValue(total, total));
  });
});

describe("N09Player sheet", () => {
  it("outlines the paste being shown with the caret after it, and keeps a wash on it later", async () => {
    const host = await mount();
    const pastedText = () => [...host.querySelectorAll("[role=document] [data-origin=pasted]")].map((el) => el.textContent).join("");
    act(() => marks(host)[0]!.click());
    expect(host.querySelector("[role=document] ins[data-origin=pasted]")?.textContent).toBe(PASTED);
    expect(host.querySelectorAll("[role=document] [aria-hidden=true]").length).toBe(1);
    // The legend under the track says what the warm wash means (the prototype's legend, in place of a note on the sheet).
    expect(host.textContent).toContain(m.legendPaste);

    press(host.querySelector("[role=group]")!, "End");
    expect(host.querySelector("[role=document] ins[data-origin=pasted]")).toBeNull();
    expect(host.querySelector("[role=document] mark[data-origin=pasted]")).not.toBeNull();
    expect(pastedText()).toBe(PASTED);
  });

  it("reads the provenance of the revision that \"Prije\" shows, not of the one after the change", async () => {
    const host = await mount();
    const pasted = () => host.querySelectorAll("[role=document] [data-origin=pasted]");
    // The paste goes in before the typed "A": read against the text after it, "A" would show as pasted in the before view.
    act(() => marks(host)[0]!.click());
    expect(pasted().length).toBeGreaterThan(0);
    act(() => host.querySelector<HTMLButtonElement>(`button[aria-label="${pm.beforeLabel}"]`)!.click());
    expect(host.querySelector(`button[aria-label="${pm.afterLabel}"]`)?.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[role=document]")!.textContent).not.toContain(PASTED);
    expect(pasted().length).toBe(0);
  });
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 2, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

const submissionId = (n: number) => `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const submission = (attempt: number, revision: number): SubmissionEvent => ({ kind: "submission", attempt, submissionId: submissionId(attempt), revision });
const withdrawal = (attempt: number, revision: number): SubmissionEvent => ({ kind: "withdrawal", attempt, submissionId: submissionId(attempt), revision });

describe("the submitted versions in the window", () => {
  const DOC = "invented-document";
  /** The player with a history read as the pages read it. */
  function Host({ player, read, pinned, current }: { player: Player; read: ReadSubmissions; pinned: number | null; current: () => boolean }) {
    const events = useSubmissions(read, DOC, true, current);
    return h(N09Player, { player, sessions: SESSIONS, target: { kind: "step", index: 1 }, submitted: pinned, submissions: events });
  }
  async function mountRead(read: ReadSubmissions, pinned: number | null = null, current = () => true): Promise<HTMLElement> {
    const r = await buildRecordV3([[append(" Prva."), append(" Druga.")], [append(" Treća.")], [append(" Četvrta."), append(" Kraj.")]]);
    const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!player.ok) throw new Error(player.reason);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root!.render(h(Host, { player, read, pinned, current })); });
    return host.querySelector<HTMLElement>("[data-rp-window]")!;
  }
  const onTrack = (win: HTMLElement) => [...win.querySelectorAll<HTMLElement>("[data-submitted]")].map((el) => [el.dataset.submitted, el.style.left]);
  const list = (win: HTMLElement) => [...win.querySelectorAll("#rp-tabpanel li")].map((li) => li.textContent!);
  const tab = (win: HTMLElement, name: string) => act(() => [...win.querySelectorAll<HTMLElement>("[role=tab]")].find((b) => b.textContent!.startsWith(name))!.click());
  const versions = (texts: readonly string[]) => texts.filter((text) => text.startsWith("Predana verzija"));

  it.each(["teacher", "student"] as const)("%s: opens the published revision from Explore without adding unavailable anchors", async (role) => {
    const r = await buildRecordV3([[append(" Prva."), append(" Druga.")], [append(" Treća.")], [append(" Kraj.")]]);
    const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!player.ok) throw new Error(player.reason);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const target = role === "teacher" ? { role, documentId: DOC } : { role, documentId: DOC, assignmentId: "a" };
    const currentWork = { target, current: () => true };
    const submissions = [submission(1, 1), withdrawal(1, 1), submission(2, 2)].map(s => ({ ...s, documentId: DOC }));
    await act(async () => { root!.render(h(N09Player, { player, sessions: SESSIONS, submissions, currentWork, perspective: role })); });
    act(() => host.querySelector<HTMLButtonElement>('button[aria-controls="rp-details"]')!.click());
    const anchors = [...host.querySelectorAll<HTMLButtonElement>("[data-explore] button")].filter(b => b.textContent!.startsWith("Predaja, promjena"));
    expect(anchors.map(b => b.textContent)).toEqual(["Predaja, promjena 3"]);
    act(() => anchors[0]!.click());
    expect(document.activeElement?.textContent).toBe("Odabrani trenutak, 3");
    expect(host.querySelector("[data-explore]")!.textContent).not.toContain("Nema komentara");
  });

  it("are all drawn, each after its own change, in its session's line and among the marks", async () => {
    const win = await mountRead(async () => [submission(1, 1), submission(2, 2), submission(3, 3)]);
    expect(onTrack(win)).toEqual([["1", "calc(40% - 2px)"], ["2", "calc(60% - 2px)"], ["3", "calc(100% - 2px)"]]);
    const rows = list(win);
    expect(versions(rows)).toEqual([1, 2, 3].map(km.submitted));
    // Every change is still counted and still in the list.
    expect(win.querySelector("[role=tab][aria-selected=true]")!.textContent).toBe(`${pm.tabChanges}5`);
    // An entry says the words of its own changes only, also when the list was first drawn before the versions were read.
    expect(rows.filter((text) => text.startsWith(km.title.type)).map((text) => ["Prva.", "Druga.", "Treća.", "Četvrta.", "Kraj."].filter((word) => text.includes(word))))
      .toEqual([["Prva."], ["Treća."], ["Četvrta.", "Kraj."]]);
    act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${m.next}"]`)!.click());
    expect(list(win).find((text) => text.includes("Druga."))).toContain("Prva.");
    // The second version stands between the third change and the fourth.
    expect(rows[rows.indexOf(km.submitted(2)) - 1]).toContain("Treća.");
    expect(rows[rows.indexOf(km.submitted(2)) + 1]).toContain("Četvrta.");
    tab(win, pm.tabSessions);
    expect(list(win).map((text) => [1, 2, 3].filter((n) => text.includes(km.submitted(n).toLowerCase())))).toEqual([[1], [2, 3]]);
    tab(win, pm.tabBookmarks);
    expect(versions(list(win))).toHaveLength(3);
    expect(win.querySelector("[role=tab][aria-selected=true]")!.textContent).toBe(`${pm.tabBookmarks}3`);
  });

  it("are none for a work that was never submitted", async () => {
    const win = await mountRead(async () => []);
    expect(onTrack(win)).toEqual([]);
    expect(win.textContent).not.toContain("Predana verzija");
  });

  it("leave the one mark of a pinned page and a working replay when the history cannot be read", async () => {
    const win = await mountRead(async () => { throw new Error("offline"); }, 3);
    expect(onTrack(win)).toEqual([["3", "calc(100% - 2px)"]]);
    act(() => win.querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
    expect(win.querySelector("[role=status] b")!.textContent).toBe(m.sliderValue(5, 5));
  });

  it("do not show a withdrawn version, nor one of another document", async () => {
    const win = await mountRead(async () => [submission(1, 1), withdrawal(1, 1), { ...submission(2, 2), documentId: "another-document" }, { ...submission(3, 3), documentId: DOC }]);
    expect(onTrack(win)).toEqual([["3", "calc(100% - 2px)"]]);
    expect(versions(list(win))).toEqual([km.submitted(3)]);
  });

  it("are marks the replay stops on when asked to", async () => {
    const win = await mountRead(async () => [submission(1, 1), submission(2, 2)]);
    flip(win, m.pauseAtMarks);
    vi.useFakeTimers();
    act(() => win.querySelector<HTMLButtonElement>("button[data-play]")!.click());
    await run();
    expect(shown(win)).toBe(m.sliderValue(2, 5));
    expect(win.querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("false");
    act(() => win.querySelector<HTMLButtonElement>("button[data-play]")!.click());
    await run();
    expect(shown(win)).toBe(m.sliderValue(3, 5));
  });

  it("are not shown once the session has ended", async () => {
    let live = true;
    const win = await mountRead(async () => { live = false; return [submission(1, 1)]; }, null, () => live);
    expect(onTrack(win)).toEqual([]);
  });
});
