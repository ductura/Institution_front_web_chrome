// @vitest-environment jsdom
// VR-2c (Ductus#2104, T1, T7, T9, T11): what "Kako je rad nastao" says of a session in which an earlier version was
// restored, through the real reads over an answer of the server. Every figure is invented.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { SummaryOutcome } from "@/client/process-summary";
import { FAKE_SUMMARY } from "../n10/fake-port";
import ProcessTimeline from "./ProcessTimeline";
import { workFrameMessages as text } from "./messages.hr";
import { readTimelineWords } from "./timeline-read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = FAKE_SUMMARY.sessions.items;
const words = items.map((s) => ({ from: s.from, to: s.to, wordsAdded: 900, wordsDeleted: 0 }));
const restores = (last: boolean) => items.map((s, i) => ({ from: s.from, to: s.to, restored: last && i === items.length - 1 }));

function serve(extra: object, rhythm = true) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const path = new URL(input instanceof Request ? input.url : String(input), "https://ductura.example.invalid").pathname;
    if (path.endsWith("/process-summary/details")) return Response.json({ summary: FAKE_SUMMARY, activeEditingMinutes: 175, keyEvents: [], sessionWords: words, ...extra });
    if (path.endsWith("/input-rhythm/setting")) return Response.json({ enabled: rhythm, changedBy: null, changedAt: null });
    if (path.endsWith("/input-rhythm")) return Response.json({ bursts: [] });
    return new Response(null, { status: 404 });
  });
}

async function draw(extra: object, rhythm = true): Promise<string> {
  serve(extra, rhythm);
  // The curve measures itself; jsdom has no observer.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  const host = document.createElement("div");
  const root = createRoot(host);
  // The figures without a paste, so that only the restore can take the speed away.
  const summary: SummaryOutcome = { kind: "ok", summary: { ...FAKE_SUMMARY, pastes: { ...FAKE_SUMMARY.pastes, listed: [] } } };
  await act(async () => { root.render(h(ProcessTimeline, { documentId: "izmisljeni-rad", summary, replayHref: null })); });
  await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
  const shown = host.textContent ?? "";
  act(() => root.unmount());
  return shown;
}
afterEach(() => { vi.unstubAllGlobals(); });

it("says that a version was restored, in the session, at its share and at the total, and gives no speed of it", async () => {
  const shown = await draw({ sessionRestores: restores(true) });
  for (const line of [text.speedRestored, text.shareRestored, text.totalRestored]) expect(shown).toContain(line);
  expect(shown).not.toContain(text.speedInserted);
});

it("says nothing of restores when there were none, and shows the speed", async () => {
  const shown = await draw({ sessionRestores: restores(false) });
  expect(shown).toMatch(/\d+ riječi\/min/);
  expect(shown).not.toMatch(/vraćen/i);
});

it("shows no speed when the restores could not be read, and does not claim one", async () => {
  const shown = await draw({ sessionRestores: null });
  expect(shown).toContain(text.sWords);
  expect(shown).not.toContain(text.statSpeed);
  expect(shown).not.toMatch(/vraćen/i);
});

it("speaks of no speed at all when the rhythm is off for the work", async () => {
  const shown = await draw({ sessionRestores: restores(true) }, false);
  expect(shown).toContain(text.totalRestored);
  expect(shown).toContain(text.shareRestored);
  expect(shown).not.toMatch(/brzin|riječi\/min/i);
});

it("still says that a version was restored while the words of the sessions are not known", async () => {
  const shown = await draw({ sessionRestores: restores(true), sessionWords: items.map((s) => ({ from: s.from, to: s.to })) });
  expect(shown).toContain(text.sRestored);
  expect(shown).not.toContain(text.shareRestored);
  expect(shown).not.toContain(text.totalRestored);
});

it("takes restores that do not belong to these sessions as not known", async () => {
  const read = async (sessionRestores: unknown) => { serve({ sessionRestores }); return (await readTimelineWords("izmisljeni-rad", items))?.restores; };
  expect(await read(restores(true))).toEqual(items.map((_, i) => i === items.length - 1));
  expect(await read(restores(true).slice(1))).toBeNull();
  expect(await read([...restores(true)].reverse())).toBeNull();
  expect(await read(null)).toBeNull();
  expect(await read(undefined)).toBeUndefined();
});
