// @vitest-environment jsdom
// "Odakle je tekst" and "Za razgovor" as a teacher meets them. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { placeRanges } from "../../shared/provenance/marked-text";
import type { TextRead } from "../../shared/provenance/text-read";
import { originMessages as m } from "./messages.hr";
import type { Moment, Unlisted } from "./moments";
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
  const rows = [...host.querySelectorAll("li > a")];
  expect(rows.map((a) => a.getAttribute("href"))).toEqual(["/r?iz=summary&odlomak=p1", "/r?iz=summary&odlomak=p2"]);
  expect(rows[0]!.textContent).toBe("1. Uvod 2 riječi");
  expect(rows[1]!.textContent).toBe("2. Metoda 2 riječi, Zalijepljeno u 1 odlomku");
  expect([...host.querySelectorAll("header li")].map((li) => li.textContent)).toEqual(["Upisano", "Zalijepljeno 1"]);
});

it("opens a part where its text came in, and at its paragraph until the record is read", async () => {
  await origin(async () => TEXT);
  const part = () => host.querySelector<HTMLAnchorElement>('[aria-label="Odlomci, 2. Metoda"] a')!;
  expect(part().getAttribute("aria-label")).toBe("1. odlomak, Zalijepljeno");
  expect(part().getAttribute("href")).toBe("/r?iz=summary&odlomak=p2");
  await act(async () => { root.render(h(TextOrigin, { documentId: "d", call: async () => TEXT, replayHref: "/r", paragraphAt: (id, way) => (id === "p2" && way === "paste" ? 7 : null) })); });
  expect(part().getAttribute("href")).toBe("/r?iz=summary&promjena=7");
});

it("goes along a bar with the arrows from one stop of the Tab key", async () => {
  const long: TextRead = { kind: "text", text: placeRanges(1, ["a", "b", "c"].map((id) => ({ id, heading: false as const, text: "Vlastiti tekst." })), ["a", "b", "c"].map((blockId) => ({ blockId, start: 0, end: 15, kind: "typed" as const, segmentRef: null }))) };
  await origin(async () => long);
  const parts = [...host.querySelectorAll<HTMLAnchorElement>('[role="group"] a')];
  const press = (key: string) => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
  act(() => parts[0]!.focus());
  await press("ArrowRight");
  expect(document.activeElement).toBe(parts[1]);
  await press("End");
  await press("ArrowRight");
  expect(document.activeElement).toBe(parts[2]);
  expect(parts.map((a) => a.tabIndex)).toEqual([-1, -1, 0]);
});

it("keeps the longest chapters of a long work on paper and says how many are left out", async () => {
  const blocks = Array.from({ length: 12 }, (_, i) => [{ id: `h${i}`, heading: true as const, level: 1, text: `Poglavlje ${i + 1}` }, { id: `p${i}`, heading: false as const, text: "riba ".repeat(i + 1).trim() }]).flat();
  await origin(async () => ({ kind: "text", text: placeRanges(1, blocks, [{ blockId: "p0", start: 0, end: 4, kind: "typed", segmentRef: null }]) }));
  const rows = [...host.querySelectorAll("ul:not(header ul) > li")];
  expect(rows).toHaveLength(12);
  expect(rows.map((li) => li.hasAttribute("data-print-hide"))).toEqual(rows.map((_, i) => i < 3));
  expect(host.textContent).toContain("Još u aplikaciji: 3 poglavlja.");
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
  expect(host.querySelectorAll("li > a")).toHaveLength(2);
});

const NOTHING: Unlisted = { details: false, notes: false, smaller: null };
const paste = (i: number): Moment => ({ kind: "paste", at: `2026-11-${10 + i}T10:00:00.000Z`, to: `2026-11-${10 + i}T10:00:00.000Z`, characters: 640 });
it("links a moment to its place in the replay; a note leads nowhere", async () => {
  await act(async () => { root.render(h(Talk, { unlisted: NOTHING, replayHref: "/r", moments: [paste(1), { kind: "note", at: "2026-11-20T10:00:00.000Z", id: "n", text: "Bilješke." }] })); });
  expect(host.querySelectorAll("a")).toHaveLength(1);
  expect(host.querySelector("a")!.getAttribute("href")).toBe("/r?iz=summary&mjesto=2026-11-11T10%3A00%3A00.000Z");
  expect(host.querySelector("a")!.textContent).toBe("Zalijepljeno 640 znakova11. 11.");
  expect(host.textContent).toContain("Napomena studenta: „Bilješke.”");
});

it("opens the whole of a long list in a window and never hides a single one", async () => {
  const show = (n: number) => act(async () => { root.render(h(Talk, { unlisted: NOTHING, replayHref: "/r", moments: Array.from({ length: n }, (_, i) => paste(i)) })); });
  await show(9);
  expect(host.querySelectorAll("li")).toHaveLength(6);
  const all = [...host.querySelectorAll("button")].find((x) => x.textContent === "Prikaži svih 9")!;
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  await act(async () => all.click());
  expect(document.querySelector("dialog")!.querySelectorAll("li")).toHaveLength(9);
  await show(7);
  expect(host.querySelectorAll("section > ul > li")).toHaveLength(7);
  expect(host.textContent).not.toContain("Prikaži");
  await show(0);
  expect(host.textContent).toContain(m.talkEmpty);
});

it("never says there is nothing when a part was not read or the record only counts it", async () => {
  await act(async () => { root.render(h(Talk, { replayHref: "/r", moments: [], unlisted: { details: true, notes: true, smaller: { count: 3, below: 200 } } })); });
  expect(host.textContent).not.toContain(m.talkEmpty);
  for (const line of [m.detailsUnread, m.notesUnread, "Umetaka kraćih od 200 znakova: 3, bez popisa."]) expect(host.textContent).toContain(line);
});

it("names the session of a moment by the number under its column", async () => {
  await act(async () => { root.render(h(Talk, { replayHref: "/r", moments: [{ kind: "import", at: "2026-11-11T10:00:00.000Z", to: "2026-11-11T10:00:00.000Z", session: 4 }], unlisted: NOTHING })); });
  expect(host.querySelector("a")!.textContent).toBe("Uvezena datotekaSesija 4, 11. 11.");
});
