// @vitest-environment jsdom
// "Odakle je tekst" and "Za razgovor" as a teacher meets them. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { placeRanges } from "../../shared/provenance/marked-text";
import type { TextRead } from "../../shared/provenance/text-read";
import { originMessages as m } from "./messages.hr";
import type { Moment } from "./moments";
import Talk from "./Talk";
import TextOrigin from "./TextOrigin";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const TEXT: TextRead = { kind: "text", text: placeRanges(1, [
  { id: "h1", heading: true, level: 1, text: "1. Uvod" }, { id: "p1", heading: false, text: "Vlastiti tekst." },
  { id: "h2", heading: true, level: 1, text: "2. Metoda" }, { id: "p2", heading: false, text: "Tuđi tekst." },
], [{ blockId: "p1", start: 0, end: 15, kind: "typed", segmentRef: null }, { blockId: "p2", start: 0, end: 11, kind: "pasted_unknown", segmentRef: null }]) };
const origin = (call: () => Promise<TextRead>, replayHref: string | null = "/r") =>
  act(async () => { root.render(h(TextOrigin, { documentId: "d", call, replayHref })); });

it("opens the replay at the first paragraph of a chapter and names what came in without typing", async () => {
  await origin(async () => TEXT);
  const rows = [...host.querySelectorAll("a")];
  expect(rows.map((a) => a.getAttribute("href"))).toEqual(["/r?iz=summary&odlomak=p1", "/r?iz=summary&odlomak=p2"]);
  expect(rows[0]!.textContent).toBe("1. Uvod2 riječi");
  expect(rows[1]!.textContent).toBe("2. Metoda2 riječi, Zalijepljeno u 1 odlomku");
  expect([...host.querySelectorAll("header li")].map((li) => li.textContent)).toEqual(["Upisano", "Zalijepljeno 1"]);
});

it("draws the chapters without links where there is no replay", async () => {
  await origin(async () => TEXT, null);
  expect(host.querySelectorAll("a")).toHaveLength(0);
  expect(host.querySelectorAll("[aria-hidden] [data-kind]")).toHaveLength(2);
});

it("says why there is no text, and reads again after a failure", async () => {
  await origin(async () => ({ kind: "notSubmitted" }));
  expect(host.textContent).toContain(m.notSubmitted);
  const call = vi.fn<() => Promise<TextRead>>().mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValue(TEXT);
  await origin(call);
  expect(host.textContent).toContain(m.unavailable);
  await act(async () => { host.querySelector("button")!.click(); });
  expect(host.querySelectorAll("a")).toHaveLength(2);
});

const paste = (i: number): Moment => ({ kind: "paste", at: `2026-11-${10 + i}T10:00:00.000Z`, characters: 640 });
it("links a moment to its place in the replay; a note leads nowhere", async () => {
  await act(async () => { root.render(h(Talk, { replayHref: "/r", moments: [paste(1), { kind: "note", at: "2026-11-20T10:00:00.000Z", id: "n", text: "Bilješke." }] })); });
  expect(host.querySelectorAll("a")).toHaveLength(1);
  expect(host.querySelector("a")!.getAttribute("href")).toBe("/r?iz=summary&mjesto=2026-11-11T10%3A00%3A00.000Z");
  expect(host.querySelector("a")!.textContent).toBe("Zalijepljeno 640 znakova11. 11.");
  expect(host.textContent).toContain("Napomena studenta: „Bilješke.”");
});

it("keeps the rest of a long list behind one line and never hides a single one", async () => {
  const show = (n: number) => act(async () => { root.render(h(Talk, { replayHref: "/r", moments: Array.from({ length: n }, (_, i) => paste(i)) })); });
  await show(9);
  expect(host.querySelector("summary")!.textContent).toBe("Još 3");
  expect(host.querySelectorAll("li")).toHaveLength(9);
  await show(7);
  expect(host.querySelector("details")).toBeNull();
  await show(0);
  expect(host.textContent).toContain(m.talkEmpty);
});
