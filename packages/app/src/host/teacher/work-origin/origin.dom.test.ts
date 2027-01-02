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
  const rows = [...host.querySelectorAll("a")];
  expect(rows.map((a) => a.getAttribute("href"))).toEqual(["/r?iz=summary&odlomak=p1", "/r?iz=summary&odlomak=p2"]);
  expect(rows[0]!.textContent).toBe("1. Uvod2 riječi");
  expect(rows[1]!.textContent).toBe("2. Metoda2 riječi, Zalijepljeno u 1 odlomku");
  expect([...host.querySelectorAll("header li")].map((li) => li.textContent)).toEqual(["Upisano", "Zalijepljeno 1 odlomak"]);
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

const NOTHING: Unlisted = { details: false, notes: false, smaller: null };
const paste = (i: number): Moment => ({ kind: "paste", at: `2026-11-${10 + i}T10:00:00.000Z`, to: `2026-11-${10 + i}T10:00:00.000Z`, characters: 640 });
it("links a moment to its place in the replay; a note leads nowhere", async () => {
  await act(async () => { root.render(h(Talk, { unlisted: NOTHING, replayHref: "/r", moments: [paste(1), { kind: "note", at: "2026-11-20T10:00:00.000Z", id: "n", text: "Bilješke." }] })); });
  expect(host.querySelectorAll("a")).toHaveLength(1);
  expect(host.querySelector("a")!.getAttribute("href")).toBe("/r?iz=summary&mjesto=2026-11-11T10%3A00%3A00.000Z");
  expect(host.querySelector("a")!.textContent).toBe("Zalijepljeno 640 znakovaPotraži sesiju11. 11.");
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
  expect(host.querySelector("a")!.textContent).toBe("Uvezena datotekaPotraži sesijuSesija 4, 11. 11.");
});

it("names an exact change only while its record is available and never for a gap", async () => {
  const moments: Moment[] = [paste(1), { kind: "gap", at: "2026-11-12T10:00:00.000Z" }];
  const show = (replayHref: string | null, changeAt: (() => number) | null) =>
    act(async () => { root.render(h(Talk, { unlisted: NOTHING, moments, replayHref, changeAt, replayOrigin: "submitted" })); });
  await show("/a", () => 7);
  const links = host.querySelectorAll("a");
  expect(links[0]!.querySelector("small")!.textContent).toBe("Prikaži promjenu");
  expect(links[0]!.getAttribute("href")).toBe("/a?iz=submitted&promjena=7");
  expect(links[1]!.textContent).toContain(m.findSession);
  expect(links[1]!.getAttribute("href")).toContain("&mjesto=");
  await show("/b", null);
  expect(host.textContent).not.toContain(m.openChange);
  expect(host.querySelector("a")!.getAttribute("href")).toContain("/b?iz=submitted&mjesto=");
  await show(null, null);
  expect(host.querySelector("a")).toBeNull();
  expect(host.textContent).toContain(m.moment.paste(640));
  expect(host.textContent).not.toContain(m.findSession);
});

it("groups the column by session and leaves what belongs to none under its own day", async () => {
  const at = (day: string) => `2026-11-${day}T10:00:00.000Z`;
  await act(async () => {
    root.render(h(Talk, { unlisted: NOTHING, replayHref: "/r", changeAt: () => 3,
      sessions: [{ from: "2026-11-11T09:00:00.000Z", to: "2026-11-11T11:00:00.000Z" }],
      versions: [{ kind: "submission" as const, revision: 1, savedMinute: at("11") }, { kind: "submission" as const, revision: 2, savedMinute: at("14") }],
      moments: [{ kind: "paste", at: at("11"), to: at("11"), characters: 640, session: 1 }, { kind: "note", at: at("12"), id: "n", text: "Bilješke." }] }));
  });
  expect(host.querySelector("h2")?.textContent).toBe("Važna mjesta");
  expect(Array.from(host.querySelectorAll("h3"), (e) => e.textContent)).toEqual(["Sesija 111. 11.", "12. 11.", "14. 11."]);
  expect(Array.from(host.querySelectorAll("li > b"), (e) => e.textContent)).toEqual(["Lijepljenje", "Verzija", "Napomena studenta", "Verzija"]);
  expect(Array.from(host.querySelectorAll("li a"), (e) => e.textContent)).toEqual(["Prikaži mjesto u radu →"]);
  expect(host.textContent).not.toMatch(/\d{1,2}:\d{2}/);
});

it("R-53: a way of the legend leads to its first paragraph, only where the page asks", async () => {
  await act(async () => { root.render(h(TextOrigin, { documentId: "d", call: async () => TEXT, replayHref: "/r", legendLinks: true })); });
  expect([...host.querySelectorAll("header li a")].map((a) => [a.textContent, a.getAttribute("href")]))
    .toEqual([["Upisano", "/r?iz=summary&odlomak=p1"], ["Zalijepljeno 1 odlomak", "/r?iz=summary&odlomak=p2"]]);
});

it("describes only the empty list when the submitted text carries an import without a separate event", async () => {
  const text = placeRanges(3, [{ id: "p", heading: false, text: "Crvene jabuke dozrijevaju u rujnu. Ubrali smo ih dvadeset." }], [
    { blockId: "p", start: 0, end: 34, kind: "imported_file", segmentRef: null },
    { blockId: "p", start: 34, end: 58, kind: "unknown_input", segmentRef: null },
  ]);
  const call = async (): Promise<TextRead> => ({ kind: "text", text });
  await act(async () => {
    root.render(h("div", {},
      h(TextOrigin, { plain: true, legendLinks: true, documentId: "d", call, replayHref: "/r" }),
      h(Talk, { plain: true, versions: [], moments: [], unlisted: NOTHING, replayHref: "/r" })));
  });
  expect(host.querySelector("header li[data-kind=import]")?.textContent).toBe("Uvezeno 1 odlomak");
  const places = host.querySelector('section[aria-labelledby="za-razgovor"]')!;
  expect(places.querySelector("h2")?.textContent).toBe("Važna mjesta");
  expect(places.querySelector("a")).toBeNull();
  expect(places.querySelector("p")?.textContent).toBe("Na ovom popisu nema izdvojenih događaja ni napomena.");
});
