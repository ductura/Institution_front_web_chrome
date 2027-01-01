// @vitest-environment jsdom
import { act, createElement as h, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { stepNotes } from "@/client/step-explanations";
import type { ChangeAt } from "../work-overview/change-at";
import type { StoryAt } from "../work-overview/paste-story";
import { n10Messages } from "./messages.hr";

import { fetchProcessSummary } from "../../../../../../src/client/process-summary";
import { readSummaryDetails } from "./port";
import { summaryMeasures as measure } from "../../shared/work-review/summary-measures.hr";
import { ProcessSummaryView } from "../../../../../../src/components/summary/ProcessSummaryView";
import { overviewHr } from "../../../../../../src/components/summary/ProcessSummaryView.messages.hr";
import { replayEntry, sessionForTarget } from "../../shared/replay-entry/entry";
import { FAKE_COMPLETE, FAKE_DETAILS, FAKE_EMPTY, FAKE_NOTES, FAKE_SUMMARY, fakeN10Port } from "./fake-port";
import { at, segmentLine, type N10Port } from "./model";
import SummaryPage, { RecordRows } from "./SummaryPage";
import Talk from "../work-origin/Talk";
import { momentsOf, unlistedOf } from "../work-origin/moments";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

async function show(port: N10Port, more: Partial<ComponentProps<typeof SummaryPage>> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(SummaryPage, { port, documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", signInHref: "/x", ...more }));
  });
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("N-10 SummaryPage", () => {
  it("R03 distinguishes session duration from active editing time supplied by the server", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const summary = FAKE_COMPLETE;
    const duration = () => host.querySelector('[data-part="editing-duration"]')?.textContent;
    await act(async () => { root!.render(h(ProcessSummaryView, { summary })); });
    expect(duration()).toContain(overviewHr.editingDuration.spanHeading);
    expect(duration()).toContain(overviewHr.editingDuration.spanMethod);
    expect(duration()).not.toContain(overviewHr.editingDuration.heading);
    const details = { activeEditingMinutes: 14, assistantTransfers: [] };
    await act(async () => { root!.render(h(ProcessSummaryView, { summary, details })); });
    expect(duration()).toContain(overviewHr.editingDuration.heading);
    expect(duration()).toContain(overviewHr.editingDuration.method);
    expect(duration()).toContain("14 min");
    expect(duration()).not.toContain(overviewHr.editingDuration.spanMethod);
  });

  it("R-27: says of a figure whether it is observed, derived or declared", async () => {
    const host = await show(fakeN10Port());
    const basis = Object.fromEntries([...host.querySelectorAll("section > div")].flatMap((row) => {
      const title = row.querySelector("h2");
      return title && title.nextElementSibling ? [[title.textContent, title.nextElementSibling.textContent]] : [];
    }));
    for (const note of [measure.period, measure.sessions, measure.gaps, measure.pastes]) {
      expect(host.textContent).toContain(note);
    }
    expect(host.textContent).not.toContain(measure.requests);
    expect(host.textContent).toContain("izvan zabilježenih praznina");
    expect(basis).toMatchObject({ Sesije: "opaženo", "Aktivno vrijeme uređivanja": "izvedeno" });
  });

  it.each([undefined, 0, 1, 2])("labels the count of %s notes as derived, leaving their words declared", async (count) => {
    const notes = Array.from({ length: count ?? 0 }, (_, i) => ({ ...FAKE_NOTES[0]!, id: String(i) }));
    const host = await show(fakeN10Port(FAKE_COMPLETE, undefined, undefined, undefined,
      count === undefined ? { kind: "unavailable" } : { kind: "ok", notes }));
    const rows = host.querySelectorAll('section[aria-labelledby="o-zapisu"] > div > span');
    expect(rows[2]!.textContent).toBe(count === undefined ? "nisu dostupne" : (count || "nema ih") + " izvedeno");
    if (count) {
      const title = [...host.querySelectorAll("h2")].find((h) => h.textContent === "Napomene studenta")!;
      expect(title.nextElementSibling?.textContent).toBe("izjavljeno");
    }
    expect(rows[2]!.parentElement?.textContent?.includes(measure.notes)).toBe(count !== undefined);
    expect(rows[0]!.textContent).toBe("bez praznina izvedeno");
    expect(rows[1]!.textContent).toMatch(/ opaženo$/);
  });

  it.each([false, true])("distinguishes no record from a browser report with no session (report %s)", (report) => {
    const host = document.createElement("div");
    root = createRoot(host);
    const summary = report ? {
      ...FAKE_EMPTY, recordState: "has_gaps" as const,
      stepsNotReceived: { evidenceKind: "declared" as const, items: [{ nextStartedAt: "2026-10-25T01:06:00.000Z" }] },
    } : FAKE_EMPTY;
    act(() => root!.render(h(RecordRows, { summary, replayHref: "/r", gapsId: null })));
    const values = host.querySelectorAll(":scope > div > span");
    expect(values[0]!.textContent).toBe(report ? "1 praznina izvedeno" : "Nedovoljno zapisa za sažetak procesa.");
    expect(host.textContent).not.toContain("Zapis je cjelovit.");
    expect(values[0]!.querySelector("a")).toBeNull();
    expect(values[1]!.textContent).toBe("Trenutačno nije dostupno.");
    expect(values[2]!.textContent).toBe("nisu dostupne");
  });

  it("R-1: the other reading changes only the caption", async () => {
    const host = await show(fakeN10Port());
    const facts = () => [...host.querySelectorAll("section")].filter((s) => s.querySelector("h2")).map((s) => s.textContent).join("|").replace(caption().textContent!, "");
    const caption = () => host.querySelector(`[aria-label="${overviewHr.perspective}"]`)!.parentElement!.querySelector("p")!;
    const before = facts();
    expect(caption().textContent).not.toContain(overviewHr.scope);
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === overviewHr.student)!.click());
    expect(caption().textContent).toContain(overviewHr.scope);
    expect(facts()).toBe(before);
  });

  it("keeps the limits outside the folded data", async () => {
    const host = await show(fakeN10Port());
    const limits = host.querySelector("details[data-record-limits]");
    expect(limits?.textContent).toContain("tko je sjedio za uređajem");
    expect(limits?.parentElement?.closest("details")).toBeNull();
  });

  it("shows a skeleton while the summary loads", async () => {
    const never = () => new Promise<never>(() => {});
    const host = await show({ summary: never, details: never, versions: never });
    expect(host.querySelector("h1")?.textContent).toBe("Sažetak procesa");
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Učitavam sažetak procesa…");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/aplikacija/nastavnik/rad/d1");
  });

  it("shows the error with a retry that reads again", async () => {
    let calls = 0;
    const port = { ...fakeN10Port(), summary: async () => (++calls === 1 ? { kind: "unavailable" as const } : (await fakeN10Port().summary("d1"))) };
    const host = await show(port);
    expect(host.querySelector("details[data-record-limits]")).not.toBeNull();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(
      "Sažetak procesa trenutačno nije moguće učitati. Pokušajte ponovno; zapis time nije zahvaćen.");
    await act(async () => { host.querySelector("button")!.click(); });
    expect(calls).toBe(2);
    expect(host.textContent).toContain("Razdoblje rada");
  });

  it("says the record is insufficient, with the reason, when nothing was recorded", async () => {
    const host = await show(fakeN10Port(FAKE_EMPTY));
    expect(host.textContent).toContain("Nedovoljno zapisa za sažetak procesa.");
    expect(host.textContent).toContain("To ne govori ništa o radu ni o studentu.");
    expect(host.textContent).not.toContain("Razdoblje rada");
    for (const note of [measure.period, measure.sessions, measure.gaps, measure.pastes]) {
      expect(host.textContent).not.toContain(note);
    }
  });

  it("draws every section of the prototype, in order", async () => {
    const host = await show(fakeN10Port());
    const titles = [...host.querySelectorAll("h2")].map((e) => e.textContent);
    expect(host.querySelector("h1")?.textContent).toBe("Sažetak procesa");
    expect(titles).toEqual(["Ukratko", "O zapisu", "Sažetak procesa", "Razdoblje rada", "Sesije", "Aktivno vrijeme uređivanja", "Verzije", "Lijepljenja", "AI pomoćnik",
      "Praznine u zapisu", "Napomene studenta", "Karta podrijetla"]);
    // DIZ-MIRNO-SAZETAK: the state of the record is the page's one highlighted surface, above the sections.
    const state = host.querySelector("[data-record-state] section")!;
    expect(document.getElementById(state.getAttribute("aria-labelledby")!)?.textContent).toBe("Stanje zapisa");
    expect(host.querySelector("[data-record-state]")?.textContent).toContain("izvedeno");
    expect(state.compareDocumentPosition(host.querySelectorAll("h2")[3]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const text = host.textContent ?? "";
    expect(text).toContain("Isti sažetak vide student i nastavnik.");
    expect(text).toContain("20. 10. 2026. u 18:05");
    expect(text).toContain("2 sesije");
    expect(text).toContain("Raspon praznine nije uračunat.");
    expect(text).toContain("2 h 55 min");
    expect(text).toContain("28. 10. 2026. u 10:50, poslano na pregled");
    expect(text).toContain("5. 11. 2026. u 21:14, predano");
    expect(text).toContain(measure.submissions);
    expect(text).not.toContain(measure.versions);
    expect(text).toContain("20. 10. 2026., odsječak oko 18:35, 640 znakova");
    expect(text).toContain("Izvor nije opažen.");
    expect(text).toContain("28. 10. 2026., odsječak oko 10:05");
    expect(text).toContain("Zapis ima praznine (vidi popis).");
    expect(text).toContain("Zapis je neizmijenjen od primitka na poslužitelj.");
    expect(text).not.toContain("Prikaži mjesto u radu");
  });

  it("says plainly what the server does not give", async () => {
    const host = await show(fakeN10Port(FAKE_COMPLETE, { kind: "unavailable" }, { kind: "unavailable" }, undefined, { kind: "unavailable" }));
    expect(host.querySelectorAll("p.meta").length).toBeGreaterThan(0);
    expect((host.textContent ?? "").match(/Trenutačno nije dostupno\./g)?.length).toBe(4);
    expect(host.textContent).toContain("Zapis nema praznina.");
    expect(host.textContent).toContain("Zapis je cjelovit.");
    expect(host.querySelector("[data-record-state]")?.textContent).toContain("izvedeno");
    expect(host.textContent).not.toContain("Raspon praznine nije uračunat.");
    expect(host.textContent).not.toContain("izvan zabilježenih praznina");
    expect(host.textContent).not.toContain(measure.versions);
    expect(host.textContent).not.toContain(measure.submissions);
    expect(host.textContent).not.toContain(measure.transfers);
  });

  it("puts the process strip across the page and the record's limits under the map (Daniel 9. 12.)", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(h(SummaryPage, { port: fakeN10Port(), documentId: "d1", workHref: "/w", signInHref: "/x",
        map: h("p", { id: "karta" }, "karta"), header: h("p", { id: "gore" }, "gore"), after: h("p", { id: "dolje" }, "dolje") }));
    });
    const top = host.querySelector("#gore")!;
    const panel = host.querySelector('section[aria-labelledby="sm-h"]')!;
    expect(top.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(top.closest("details")).toBeNull();
    expect(panel.closest("details")!.querySelector("summary")!.textContent).toContain("Svi podaci");
    expect(panel.closest("details")!.contains(host.querySelector("#dolje"))).toBe(true);
    const map = host.querySelector("#karta")!;
    expect(map.parentElement).toBe(host.querySelector("#dolje")!.parentElement);
    expect(map.nextElementSibling?.id).toBe("dolje");
    expect(host.querySelector("[data-record-state]")?.getAttribute("data-record-state")).toBe("has_gaps");
  });

  it("NTE-RS-1: puts the work digest above the strip, from the summary already read; none before it is read", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const seen: number[] = [];
    const digest = (read: { summary: { sessions: { count: number } } }) => { seen.push(read.summary.sessions.count); return h("p", { id: "sazetak-rada" }, "sažetak"); };
    await act(async () => {
      root!.render(h(SummaryPage, { port: fakeN10Port(), documentId: "d1", workHref: "/w", signInHref: "/x",
        header: h("p", { id: "gore" }, "gore"), digest }));
    });
    const top = host.querySelector("#sazetak-rada")!;
    expect(top.compareDocumentPosition(host.querySelector("#gore")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(seen.at(-1)).toBe((await fakeN10Port().summary("d1") as { summary: { sessions: { count: number } } }).summary.sessions.count);
    act(() => root!.unmount());
    const never = () => new Promise<never>(() => {});
    root = createRoot(host);
    await act(async () => {
      root!.render(h(SummaryPage, { port: { summary: never, details: never, versions: never }, documentId: "d1", workHref: "/w", signInHref: "/x", digest }));
    });
    expect(host.querySelector("#sazetak-rada")).toBeNull();
  });

  it("opens each recorded session from its own card when a replay route is mounted", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => {
      root!.render(h(SummaryPage, { port: fakeN10Port(), documentId: "d1", workHref: "/w", signInHref: "/x",
        replayHref: "/w/reprodukcija" }));
    });
    // 3-R09, 3-R10: every moment of the card at the top is a way into the replay.
    const moments = [...host.querySelectorAll("[data-glimpse] ol li")];
    expect(moments.length).toBeGreaterThan(0);
    expect(moments.length).toBeLessThanOrEqual(5);
    for (const moment of moments) expect(moment.querySelector("a")?.getAttribute("href")).toMatch(/^\/w\/reprodukcija\?iz=summary&mjesto=/);
    const outside = [...host.querySelectorAll('a[href^="/w/reprodukcija"]')].filter((a) => !a.closest("[data-glimpse]"));
    expect(outside.map((a) => a.getAttribute("href"))).toEqual([
      // The bar's own "Reprodukcija", then each session.
      "/w/reprodukcija?iz=summary",
      // Without the record a session is only searched for by its start (after "O zapisu"'s first and last event).
      "/w/reprodukcija?iz=summary&mjesto=2026-10-20T16%3A05%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-28T09%3A50%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-20T16%3A05%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-28T09%3A50%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-20T16%3A05%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-28T08%3A30%3A00.000Z",
      // The version submitted within the second session, then the paste and the transfer.
      "/w/reprodukcija?iz=summary&mjesto=2026-10-28T09%3A50%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-20T16%3A35%3A00.000Z",
      "/w/reprodukcija?iz=summary&mjesto=2026-10-28T09%3A05%3A00.000Z",
    ]);
  });

  it("has the replay's bar with both ways off the page, and tells about the record in rows", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => {
      root!.render(h(SummaryPage, { port: fakeN10Port(), documentId: "d1", workHref: "/w", signInHref: "/x", replayHref: "/w/reprodukcija" }));
    });
    expect(Array.from(host.querySelectorAll("header nav a"), (a) => [a.textContent, a.getAttribute("href")])).toEqual([
      ["Reprodukcija", "/w/reprodukcija?iz=summary"], ["Natrag na rad", "/w"]]);
    const about = host.querySelector('section[aria-labelledby="o-zapisu"]')!;
    expect(Array.from(about.querySelectorAll(":scope > div > b"), (b) => b.textContent)).toEqual(["Cjelovitost", "Prvi i posljednji događaj", "Napomene studenta"]);
    expect(about.textContent).toContain("1 praznina");
    expect(about.textContent).toContain("Zapis je neizmijenjen od primitka na poslužitelj.");
    expect(about.querySelector("details[data-record-limits]")).not.toBeNull();
    expect(about.textContent).toContain("Svi podaci");
  });

  it("shows neither strip nor limits before the summary is read", async () => {
    const never = () => new Promise<never>(() => {});
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(h(SummaryPage, { port: { summary: never, details: never, versions: never }, documentId: "d1", workHref: "/w", signInHref: "/x",
        header: h("p", { id: "gore" }, "gore"), after: h("p", { id: "dolje" }, "dolje") }));
    });
    expect(host.querySelector("#gore")).toBeNull();
    expect(host.querySelector("#dolje")).toBeNull();
  });

  it("3-R11: a card of \"Ukratko\" chooses what the list beside the page shows, and a second press shows all again", async () => {
    const host = await show(fakeN10Port(), { aside: (read) => h(Talk, { versions: read.versions ?? [], replayHref: null,
      moments: momentsOf(read.summary, read.details, read.notes), unlisted: unlistedOf(read.summary, read.details, read.notes) }) });
    const kinds = () => [...host.querySelectorAll("aside li[data-kind]")].map((li) => li.getAttribute("data-kind"));
    const card = (kind: string) => host.querySelector<HTMLButtonElement>(`[data-glimpse] button[data-kind="${kind}"]`)!;
    const all = kinds();
    expect(new Set(all).size).toBeGreaterThan(1);
    act(() => card("paste").click());
    expect(card("paste").getAttribute("aria-pressed")).toBe("true");
    expect(kinds().length).toBeGreaterThan(0);
    expect(new Set(kinds())).toEqual(new Set(["paste"]));
    act(() => card("versions").click());
    expect(card("paste").getAttribute("aria-pressed")).toBe("false");
    for (const kind of kinds()) expect(["review", "submitted"]).toContain(kind);
    act(() => card("versions").click());
    expect(kinds()).toEqual(all);
    // A card with nothing behind it cannot be pressed.
    for (const button of host.querySelectorAll<HTMLButtonElement>("[data-glimpse] button")) {
      expect(button.disabled).toBe(["0", "nije dostupno"].includes(button.querySelector("b")!.textContent!));
    }
  });

  // R-53: each link is read back the way the replay reads it, against the sessions of the same record.
  const spans = [
    { number: 1, startedAt: "2026-10-20T16:05:00.000Z", endedAt: "2026-10-20T17:40:00.000Z" },
    { number: 2, startedAt: "2026-10-28T08:30:00.000Z", endedAt: "2026-10-28T09:50:00.000Z" },
  ];
  const opens = (link: Element) => {
    const { target } = replayEntry(new URL(link.getAttribute("href")!, "https://x").search, "/w", "teacher");
    return target?.kind === "step" ? { step: target.index } : { session: sessionForTarget(target, spans) };
  };
  const linksOf = (host: Element, title: string) => {
    const section = [...host.querySelectorAll('section[aria-labelledby="sm-h"] section')].find((s) => s.querySelector("h2")?.textContent === title)!;
    return [...section.querySelectorAll('a[href^="/w/reprodukcija"]')].map((a) => [a.textContent, opens(a)]);
  };

  it("R-53: a claim leads to the very change when the record names it", async () => {
    const changeAt = (event: { kind: string }) => (event.kind === "paste" ? 7 : 9);
    const host = await show(fakeN10Port(), { replayHref: "/w/reprodukcija", changeAt, firsts: new Map([[spans[1]!.startedAt, 11]]) });
    expect(linksOf(host, "Lijepljenja")).toEqual([["Prikaži mjesto u radu", { step: 7 }]]);
    expect(linksOf(host, "AI pomoćnik")).toEqual([["Prikaži mjesto u radu", { step: 9 }]]);
    // A session the record cannot name is searched for, never claimed.
    expect(linksOf(host, "Sesije")).toEqual([["Potraži sesiju", { session: 1 }], ["Reprodukcija", { step: 11 }]]);
  });

  it("R-53: without the record a minute only finds its session", async () => {
    const host = await show(fakeN10Port(), { replayHref: "/w/reprodukcija" });
    expect(linksOf(host, "Razdoblje rada")).toEqual([["Potraži sesiju", { session: 1 }], ["Potraži sesiju", { session: 2 }]]);
    expect(linksOf(host, "Lijepljenja")).toEqual([["Potraži sesiju", { session: 1 }]]);
    expect(linksOf(host, "AI pomoćnik")).toEqual([["Potraži sesiju", { session: 2 }]]);
    // The fake's gap starts outside every session, so it has no moment to show.
    expect(linksOf(host, "Praznine u zapisu")).toEqual([]);
    const about = host.querySelector('section[aria-labelledby="o-zapisu"]')!;
    expect([...about.querySelectorAll(':scope > div a[href^="/w/"]')].map((a) => [a.textContent, opens(a)]))
      .toEqual([["Potraži prvu sesiju", { session: 1 }], ["Potraži zadnju sesiju", { session: 2 }]]);
  });

  it("R-53: a gap leads to the session it follows", async () => {
    const gap = { previousEndedAt: spans[0]!.endedAt, nextStartedAt: spans[1]!.startedAt };
    const summary = { ...FAKE_SUMMARY, gaps: { ...FAKE_SUMMARY.gaps, items: [gap] } };
    const host = await show(fakeN10Port(summary), { replayHref: "/w/reprodukcija" });
    expect(linksOf(host, "Praznine u zapisu")).toEqual([["Potraži sesiju", { session: 1 }]]);
  });

  it("R-53: a version leads to its session only when it was saved within one", async () => {
    const versions = { kind: "ready" as const, versions: [
      { kind: "submission" as const, revision: 1, savedMinute: "2026-10-28T09:00:00.000Z" },
      { kind: "submission" as const, revision: 2, savedMinute: "2026-10-29T09:00:00.000Z" },
    ] };
    const host = await show({ ...fakeN10Port(), versions: async () => versions }, { replayHref: "/w/reprodukcija" });
    expect(linksOf(host, "Verzije")).toEqual([["Potraži sesiju", { session: 2 }]]);
  });

  it("R-53: no replay, no link to it", async () => {
    const host = await show(fakeN10Port());
    expect([...host.querySelectorAll("a")].filter((a) => a.getAttribute("href")!.includes("reprodukcija"))).toEqual([]);
  });

  it("R-53: a figure opens the folded data and moves to what explains it", async () => {
    Element.prototype.scrollIntoView = () => {};
    const host = await show(fakeN10Port(), { header: h("h2", { id: "kako-je-nastao" }, "gore") });
    const gaps = host.querySelector('a[href="#sm-praznine"]') as HTMLAnchorElement;
    expect(gaps.textContent).toBe("1 praznina");
    expect(host.querySelector("#sm-praznine")!.closest("details")!.open).toBe(false);
    act(() => gaps.click());
    expect(host.querySelector("#sm-praznine")!.closest("details")!.open).toBe(true);
    expect(document.activeElement?.id).toBe("sm-praznine");
    const up = [...host.querySelectorAll('a[href="#kako-je-nastao"]')] as HTMLAnchorElement[];
    expect(up).toHaveLength(2);
    act(() => up[0]!.click());
    expect(document.activeElement?.id).toBe("kako-je-nastao");
  });
});

describe("N-10 SummaryPage, steps not received (OS-2)", () => {
  const minute = "2026-10-12T08:02:00.000Z";
  it.each([{ previousEndedAt: minute, nextStartedAt: minute }, { nextStartedAt: minute }])(
    "opens the session of the declared gap for %o", async (step) => {
      const end = "2026-10-12T08:04:00.000Z";
      const summary = {
        ...FAKE_EMPTY, recordState: "has_gaps" as const,
        sessions: { ...FAKE_EMPTY.sessions, count: 1, items: [{ from: minute, to: end }] },
        stepsNotReceived: { evidenceKind: "declared" as const, items: [step] },
      };
      const host = await show(fakeN10Port(summary), { replayHref: "/w/reprodukcija" });
      const row = host.querySelector("#sm-praznine li")!;
      expect(row.textContent).toContain("Vrsta dokaza: izjavljeno.");
      expect(host.querySelector("[data-record-state]")?.textContent).toContain("izvedeno");
      expect(row.textContent?.match(/10:02/g)).toHaveLength(1);
      const link = row.querySelector("a")!;
      expect(link?.textContent).toBe("Potraži sesiju");
      const { target } = replayEntry(new URL(link.getAttribute("href")!, "https://x").search, "/w", "teacher");
      expect(target).toEqual({ kind: "place", at: minute });
      expect(sessionForTarget(target, [{ number: 1, startedAt: minute, endedAt: end }])).toBe(1);
    },
  );

  it.each([
    ["2026-12-27T23:20:00.000Z", "28. 12. 2026. u 00:20"],
    ["2026-10-12T07:02:00.000Z", "12. 10. 2026. u 09:02"],
    [minute, "12. 10. 2026. u 10:02"],
  ])("matches the student's declared gap time for %s", async (nextStartedAt, time) => {
    const summary = {
      ...FAKE_EMPTY, recordState: "has_gaps" as const,
      stepsNotReceived: { evidenceKind: "declared" as const, items: [{ nextStartedAt }, { previousEndedAt: nextStartedAt, nextStartedAt }] },
    };
    const host = await show(fakeN10Port(summary));
    const rows = host.querySelectorAll("#sm-praznine li");
    expect(rows[0]?.textContent).toContain(`Dio ranijih koraka nije stigao na poslužitelj: prije ${time}.`);
    expect(rows[1]?.textContent).toContain(`Dio ranijih koraka nije stigao na poslužitelj: ${time}.`);
  });

  it("offers no replay link for a declared minute outside the sessions", async () => {
    const summary = {
      ...FAKE_COMPLETE, recordState: "has_gaps" as const,
      stepsNotReceived: { evidenceKind: "declared" as const, items: [{ nextStartedAt: minute }] },
    };
    const host = await show(fakeN10Port(summary), { replayHref: "/w/reprodukcija" });
    expect(host.querySelector("#sm-praznine li a")).toBeNull();
  });

  it("lists them among the gaps and states the record has gaps", async () => {
    const summary = {
      ...FAKE_COMPLETE, recordState: "has_gaps" as const,
      stepsNotReceived: { evidenceKind: "declared" as const, items: [{ nextStartedAt: FAKE_COMPLETE.sessions.items[0]!.from }] },
    };
    const port: N10Port = { ...fakeN10Port(FAKE_COMPLETE), summary: async () => ({ kind: "ok", summary }) };
    const host = await show(port);
    const text = host.textContent!;
    expect(text).toContain("Dio ranijih koraka nije stigao na poslužitelj: prije");
    expect(text).toContain("Vrsta dokaza: izjavljeno.");
    expect(text).toContain("Zapis ima praznine (vidi popis).");
    expect(text).not.toContain("Zapis nema praznina.");
    const integrity = host.querySelector('section[aria-labelledby="o-zapisu"] > div > span')!;
    expect(integrity.textContent).toBe("1 praznina izvedeno");
    expect(integrity.querySelector('a[href="#sm-praznine"]')?.textContent).toBe("1 praznina");
    // Only declared rows: the section is tagged so, never as observed.
    expect(host.querySelector("#sm-praznine h2")!.parentElement!.textContent).toBe("Praznine u zapisuizjavljeno");
  });

  it("writes a reversed pair as before the later time, for both kinds", async () => {
    const pair = { previousEndedAt: "2026-10-19T12:05:00.000Z", nextStartedAt: "2026-10-19T08:41:00.000Z" };
    const summary = {
      ...FAKE_COMPLETE, recordState: "has_gaps" as const,
      gaps: { evidenceKind: "observed" as const, items: [pair] },
      stepsNotReceived: { evidenceKind: "declared" as const, items: [pair] },
    };
    const port: N10Port = { ...fakeN10Port(FAKE_COMPLETE), summary: async () => ({ kind: "ok", summary }) };
    const rows = [...(await show(port)).querySelector("#sm-praznine")!.querySelectorAll("li")].map((li) => li.textContent!);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("Vrsta dokaza: opaženo.");
    expect(rows[1]).toContain("Vrsta dokaza: izjavljeno.");
    for (const row of rows) {
      expect(row).toMatch(/prije/i);
      expect(row).not.toContain("14:05");
    }
  });
});

it("distinguishes the repeated hour in both periods, session and observed break", async () => {
  const from = "2026-10-25T00:55:00.000Z", to = "2026-10-25T01:06:00.000Z";
  const host = await show(fakeN10Port({
    ...FAKE_SUMMARY, sessions: { ...FAKE_SUMMARY.sessions, count: 1, items: [{ from, to }] },
    gaps: { evidenceKind: "observed", items: [{ previousEndedAt: from, nextStartedAt: to }] },
  }));
  const first = "25. 10. 2026. u 02:55 (UTC+2)", last = "25. 10. 2026. u 02:06 (UTC+1)";
  expect(host.textContent).toContain(`${first}, ${last}`);
  const period = [...host.querySelectorAll("section")].find((s) => s.querySelector("h2")?.textContent === "Razdoblje rada");
  expect(period?.textContent).toContain(first);
  expect(period?.textContent).toContain(last);
  expect(host.textContent).toContain("25. 10. 2026., 2:55 (UTC+2) do 2:06 (UTC+1)");
  expect(host.textContent).toContain(`Od verzije ${first} do verzije ${last}.`);
});

it.each([true, false])("links to a transfer only for matching summary projections (%s)", async aligned => {
  const older = { ...FAKE_COMPLETE, sessions: { ...FAKE_COMPLETE.sessions, count: 1, items: FAKE_COMPLETE.sessions.items.slice(0, 1) } };
  const main = await fetchProcessSummary("d1", () => true, {
    fetchImpl: async () => Response.json(aligned ? Object.fromEntries(Object.entries(FAKE_COMPLETE).reverse()) : older),
  });
  const extra = await readSummaryDetails("d1", () => true, {
    fetchImpl: async () => Response.json({ summary: FAKE_COMPLETE, ...FAKE_DETAILS }),
  });
  expect([main.kind, extra.kind]).toEqual(["ok", "ok"]);
  const host = await show({ ...fakeN10Port(FAKE_COMPLETE, extra, { kind: "ready", versions: [] }), summary: async () => main },
    { workHref: "/w", replayHref: "/w/reprodukcija" });
  const minutes = [...host.querySelectorAll<HTMLAnchorElement>("a[href]")].map(link => new URL(link.href).searchParams.get("mjesto"));
  expect(minutes.includes(FAKE_DETAILS.keyEvents[0]!.at.from)).toBe(aligned);
});

it("passes the exact same summary to the session graph and the highlights", async () => {
  const overview: unknown[] = [];
  const digest: unknown[] = [];
  await show(fakeN10Port(FAKE_COMPLETE), {
    header: read => { overview.push(read.summary); return null; },
    digest: read => { digest.push(read.summary); return null; },
  });
  expect(overview).toHaveLength(1);
  expect(overview[0]).toBe(FAKE_COMPLETE);
  expect(digest).toHaveLength(1);
  expect(digest[0]).toBe(overview[0]);
});

describe("R-3: the story of a paste", () => {
  const span = { from: "2026-10-28T08:30:00.000Z", to: "2026-10-28T09:50:00.000Z" };
  const step = { segmentHash: "a".repeat(64), sequence: 1, step: 1 };
  const row = { id: "00000000-0000-4000-8000-000000000001", eventId: `step-note/${step.segmentHash}/1/1`, context: "other" as const, text: "Probno objašnjenje.", supersedes: null, at: "2026-10-28T10:00:00.000Z" };
  const known = (story: StoryAt, index: number | null = 7) => Object.assign((event: { kind: string }) => (event.kind === "paste" ? index : null), { story }) as ChangeAt;
  const paste = (host: Element) => [...host.querySelectorAll('section[aria-labelledby="sm-h"] section')].find((s) => s.querySelector("h2")?.textContent === "Lijepljenja")!;

  afterEach(() => vi.restoreAllMocks());

  it("shows the later rework with its way and the explanation with its time", async () => {
    vi.spyOn(stepNotes, "list").mockResolvedValue({ kind: "ok", rows: [row] });
    const host = await show(fakeN10Port(), { replayHref: "/w/reprodukcija", changeAt: known(() => ({ step, later: { index: 9, at: span }, whole: true })) });
    expect(paste(host).textContent).toContain(n10Messages.laterEdit(segmentLine(span)));
    expect(paste(host).textContent).toContain(n10Messages.explanation(row.text, at(row.at)));
    const link = [...paste(host).querySelectorAll("a")].find((a) => a.textContent === n10Messages.laterJump)!;
    expect(replayEntry(new URL(link.getAttribute("href")!, "https://x").search, "/w", "teacher").target).toEqual({ kind: "step", index: 9 });
    expect(paste(host).textContent).not.toMatch(/sumnj|upozor/i);
  });

  it("says plainly when there is no rework and no explanation, or the notes cannot be read", async () => {
    const list = vi.spyOn(stepNotes, "list").mockResolvedValue({ kind: "ok", rows: [] });
    const none = known(() => ({ step, later: null, whole: true }));
    const host = await show(fakeN10Port(), { replayHref: "/w/reprodukcija", changeAt: none });
    expect(paste(host).textContent).toContain(n10Messages.laterNone);
    expect(paste(host).textContent).toContain(n10Messages.explanationNone);
    act(() => root!.unmount());
    list.mockResolvedValue({ kind: "unavailable" });
    const again = await show(fakeN10Port(), { replayHref: "/w/reprodukcija", changeAt: none });
    expect(paste(again).textContent).toContain(n10Messages.explanationUnavailable);
  });

  it("ties nothing to a paste the record does not name exactly, and reads nothing before the record", async () => {
    const list = vi.spyOn(stepNotes, "list").mockResolvedValue({ kind: "ok", rows: [row] });
    const host = await show(fakeN10Port(), { replayHref: "/w/reprodukcija", changeAt: known(() => null, null) });
    expect(paste(host).textContent).toContain(n10Messages.storyUnknown);
    expect(paste(host).textContent).not.toContain(row.text);
    act(() => root!.unmount());
    list.mockClear();
    await show(fakeN10Port(), { replayHref: "/w/reprodukcija" });
    expect(list).not.toHaveBeenCalled();
  });
});
