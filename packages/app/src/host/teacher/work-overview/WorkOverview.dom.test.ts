// @vitest-environment jsdom
// VR-2c (Ductus#2104, T1, T7, T9, T11): what "Kako je rad nastao" says of a session in which an earlier version was
// restored, through the real reads over an answer of the server. Every figure is invented.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { SummaryOutcome } from "@/client/process-summary";
import { indicatorNotes as meaning } from "../../shared/work-review/indicator-notes.hr";
import { FAKE_SUMMARY } from "../n10/fake-port";
import WorkOverview from "./WorkOverview";
import { overviewMessages as m } from "./messages.hr";
import { workFrameMessages as text } from "../n06/messages.hr";
import { rhythmMessages as rhythm } from "../review/rhythm/messages.hr";
import { readTimelineWords } from "../n06/timeline-read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = FAKE_SUMMARY.sessions.items;
const words = items.map((s) => ({ from: s.from, to: s.to, wordsAdded: 900, wordsDeleted: 0 }));
const restores = (last: boolean) => items.map((s, i) => ({ from: s.from, to: s.to, restored: last && i === items.length - 1 }));

function serve(extra: object, rhythm = true) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input), "https://ductura.example.invalid").pathname;
    if (path.endsWith("/process-summary/details")) return Response.json({ summary: summary().summary, activeEditingMinutes: 175, keyEvents: [], sessionWords: words, ...extra });
    if (path.endsWith("/input-rhythm/setting")) return Response.json({ enabled: rhythm, changedBy: null, changedAt: null });
    if (path.endsWith("/input-rhythm")) return Response.json({ bursts: [] });
    return new Response(null, { status: 404 });
  });
}

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 20)); });
const summary = (listed = false) => ({ kind: "ok" as const, summary: listed ? FAKE_SUMMARY : { ...FAKE_SUMMARY, pastes: { ...FAKE_SUMMARY.pastes, listed: [] } } });
let host: HTMLElement, root: ReturnType<typeof createRoot>;
async function open(of: SummaryOutcome, replayHref: string | null = null) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root.render(h(WorkOverview, { documentId: "izmisljeni-rad", summary: of, replayHref })); });
  await settle();
}
const columns = () => [...host.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];

/** The text with the last session chosen; the figures without a paste, so that only the restore can take the speed away. */
async function draw(extra: object, rhythm = true): Promise<string> {
  serve(extra, rhythm);
  await open(summary());
  act(() => columns().at(-1)!.click());
  return host.textContent ?? "";
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); history.replaceState(null, "", "/"); vi.unstubAllGlobals(); });

it("says that a version was restored, in the session, at its share and at the total, and gives no speed of it", async () => {
  const shown = await draw({ sessionRestores: restores(true) });
  for (const line of [text.sRestoredSpeed, m.restoredWords]) expect(shown).toContain(line);
  expect(shown).toContain(`${text.sSpeed}: ${text.speedNone}`);
  expect(shown).not.toContain(text.speedInserted);
});

it("says nothing of restores when there were none, and shows the speed", async () => {
  const shown = await draw({ sessionRestores: restores(false) });
  expect(shown).toMatch(/\d+ riječi\/min/);
  expect(shown).toContain(text.speedNote);
  for (const line of [meaning.days, meaning.additions, meaning.rate, meaning.share, meaning.timeline]) expect(shown).toContain(line);
  expect(shown).toContain(text.speedSessionBasis);
  expect(shown).toContain(text.inputBasis);
  expect(host.querySelector("details:has(summary)")?.textContent).toContain(rhythm.usual);
  expect(shown.split(rhythm.usual)).toHaveLength(2);
  expect(shown).not.toMatch(/vraćen/i);
});

it("shows no speed when the restores could not be read, and does not claim one", async () => {
  const shown = await draw({ sessionRestores: null });
  expect(shown).toContain(m.words(900));
  expect(shown).not.toContain(text.statSpeed);
  expect(shown).not.toContain(meaning.rate);
  expect(shown).not.toMatch(/vraćen/i);
});

it("speaks of no speed at all when the rhythm is off for the work", async () => {
  const shown = await draw({ sessionRestores: restores(true) }, false);
  expect(shown).toContain(m.restoredWords);
  expect(shown).toContain(text.sRestored);
  expect(shown).toContain(text.timelineNote);
  expect(shown).not.toMatch(/brzin|riječi\/min|pauz|ritm/i);
  expect(host.querySelector("[data-pause]")).toBeNull();
});

it("still says that a version was restored while the words of the sessions are not known", async () => {
  const shown = await draw({ sessionRestores: restores(true), sessionWords: items.map((s) => ({ from: s.from, to: s.to })) });
  expect(shown).toContain(text.sRestoredSpeed);
  expect(shown).not.toContain(m.restoredWords);
});

it("takes restores that do not belong to these sessions as not known", async () => {
  const read = async (sessionRestores: unknown) => { serve({ sessionRestores }); return (await readTimelineWords("izmisljeni-rad", summary().summary))?.restores; };
  expect(await read(restores(true))).toEqual(items.map((_, i) => i === items.length - 1));
  expect(await read(restores(true).slice(1))).toBeNull();
  expect(await read([...restores(true)].reverse())).toBeNull();
  expect(await read(null)).toBeNull();
  expect(await read(undefined)).toBeUndefined();
});

it("draws one column for each session, named in words, and opens and closes its figures", async () => {
  serve({ summary: FAKE_SUMMARY, keyEvents: [{ kind: "ai-transfer", at: { from: "2026-10-28T09:05:00.000Z", to: "2026-10-28T09:05:00.000Z" } }], sessionRestores: restores(false) });
  await open(summary(true), "/w/reprodukcija");
  expect(columns()).toHaveLength(items.length);
  expect(columns()[0]!.querySelector(".visually-hidden")!.textContent).toContain(m.events.paste);
  expect(columns()[1]!.querySelector(".visually-hidden")!.textContent).toContain(m.events.assistant);
  // Until the record is read the kinds are not known, so none is named.
  expect(host.textContent).not.toContain(m.kind.type);
  expect(host.textContent).toContain(m.choose);
  act(() => columns()[1]!.click());
  expect(columns().map((c) => c.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
  expect(host.querySelector("#odabrana-sesija")!.textContent).toBe(text.sessionOf(2, 2));
  // The record is not read here, so no link pretends to know where the session is; e2e/work-overview.spec.ts opens the one it does know.
  expect([...host.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/w/reprodukcija?iz=summary"]);
  act(() => columns()[1]!.click());
  expect(host.querySelector("#odabrana-sesija")).toBeNull();
});

it("chooses the session a return from the replay names, and moves the focus to it", async () => {
  history.replaceState(null, "", `/?sesija=${encodeURIComponent(items[0]!.from)}`);
  serve({});
  await open(summary());
  expect(host.querySelector("#odabrana-sesija")!.textContent).toBe(text.sessionOf(1, 2));
  expect(document.activeElement).toBe(host.querySelector("#odabrana-sesija"));
});

it("takes the figures, the speed and the marked session away when the next reading fails, and gives them back after it (R-203)", async () => {
  expect(await draw({ sessionRestores: restores(false) })).toMatch(/\d+ riječi\/min/);
  const again = async (of: SummaryOutcome) => {
    await act(async () => { root.render(h(WorkOverview, { documentId: "izmisljeni-rad", summary: of, replayHref: null })); });
    await settle();
  };
  await again({ kind: "unavailable" });
  expect(host.querySelector('[role="status"]')?.textContent).toBe(text.timelineUnavailable);
  expect(columns()).toHaveLength(0);
  // The heading is the only other text left: no figure, no speed, no claim of an empty or a damaged record.
  expect(host.textContent).toBe(`${text.timeline}${text.timelineUnavailable}`);
  await again(summary());
  expect(columns()).toHaveLength(items.length);
  expect(host.textContent).toMatch(/\d+ riječi\/min/);
});

it("does not show the speed of one work at another while its rhythm is read (R-203)", async () => {
  expect(await draw({ sessionRestores: restores(false) })).toMatch(/\d+ riječi\/min/);
  serve({ sessionRestores: restores(false), sessionWords: words.map(row => ({ ...row, wordsAdded: 47 })) }, false);
  await act(async () => { root.render(h(WorkOverview, { documentId: "drugi-ogledni-rad", summary: summary(), replayHref: null })); });
  expect(host.textContent).not.toMatch(/riječi\/min/);
  await settle();
  expect(host.textContent).not.toMatch(/riječi\/min/);
  expect(host.textContent).not.toContain(m.words(900));
});

it("removes word counts, transfers and restores when only paste data differ in otherwise identical sessions", async () => {
  const at = "2026-10-28T09:05:00.000Z";
  serve({ keyEvents: [{ kind: "ai-transfer", at: { from: at, to: at } }], sessionRestores: restores(true) });
  await open(summary());
  expect(columns()[1]!.textContent).toContain(m.events.assistant);
  await act(async () => root!.render(h(WorkOverview, { documentId: "izmisljeni-rad", summary: summary(true), replayHref: null })));
  expect(columns()).toHaveLength(items.length);
  expect(columns()[0]!.textContent).toContain(m.events.paste);
  expect(columns()[1]!.textContent).not.toContain(m.events.assistant);
  act(() => columns()[1]!.click());
  expect(host.textContent).not.toContain(m.restoredWords);
  expect(host.textContent).not.toContain(m.words(900));
  expect(await readTimelineWords("izmisljeni-rad", FAKE_SUMMARY)).toBeNull();
});

it.each([true, false])("limits session words and speed to the matching paste projection (%s)", async aligned => {
  const end = items[1]!.to;
  const fresh = { ...FAKE_SUMMARY, pastes: { ...FAKE_SUMMARY.pastes, listed: [
    { ...FAKE_SUMMARY.pastes.listed[0]!, at: { from: end, to: end } },
  ] } };
  serve({ summary: fresh, sessionRestores: restores(false), sessionWords: words.map(row => ({ ...row, wordsAdded: 847 })) });
  await open(aligned ? { kind: "ok", summary: fresh } : summary());
  act(() => columns().at(-1)!.click());
  const shown = host.querySelector("#odabrana-sesija")!.parentElement!.parentElement!.textContent!;
  expect(shown).not.toMatch(/\d+ riječi\/min/);
  expect(shown.includes(m.words(847))).toBe(aligned);
});

it("gives the same sessions as a table, drawn once it is opened", async () => {
  serve({ sessionRestores: restores(false) });
  await open(summary());
  expect(host.querySelector("table")).toBeNull();
  const fold = [...host.querySelectorAll("details")].find((d) => d.querySelector("summary")?.textContent === m.table.open)!;
  await act(async () => { fold.open = true; fold.dispatchEvent(new Event("toggle")); });
  const rows = [...fold.querySelectorAll("tbody tr")];
  expect(rows).toHaveLength(items.length);
  expect(rows[0]!.textContent).toContain("900");
});
