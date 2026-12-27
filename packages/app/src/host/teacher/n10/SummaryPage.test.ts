// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { overviewHr } from "../../../../../../src/components/summary/ProcessSummaryView.messages.hr";
import { FAKE_COMPLETE, FAKE_EMPTY, fakeN10Port } from "./fake-port";
import type { N10Port } from "./model";
import SummaryPage from "./SummaryPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

async function show(port: N10Port, anchors?: ReadonlySet<string>) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(SummaryPage, { port, documentId: "d1", workHref: "/aplikacija/nastavnik/rad/d1", signInHref: "/x", anchors }));
  });
  return host;
}

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

describe("N-10 SummaryPage", () => {
  it("R-27: says of a figure whether it is observed, derived or declared", async () => {
    const host = await show(fakeN10Port());
    const basis = Object.fromEntries([...host.querySelectorAll("section > div")].flatMap((row) => {
      const title = row.querySelector("h2");
      return title && title.nextElementSibling ? [[title.textContent, title.nextElementSibling.textContent]] : [];
    }));
    expect(basis).toMatchObject({ Sesije: "opaženo", "Aktivno vrijeme uređivanja": "izvedeno" });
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
  });

  it("draws every section of the prototype, in order", async () => {
    const host = await show(fakeN10Port());
    const titles = [...host.querySelectorAll("h2")].map((e) => e.textContent);
    expect(host.querySelector("h1")?.textContent).toBe("Sažetak procesa");
    expect(titles).toEqual(["O zapisu", "Sažetak procesa", "Razdoblje rada", "Sesije", "Aktivno vrijeme uređivanja", "Verzije", "Lijepljenja", "AI pomoćnik",
      "Praznine u zapisu", "Napomene studenta", "Karta podrijetla"]);
    // DIZ-MIRNO-SAZETAK: the state of the record is the page's one highlighted surface, above the sections.
    const state = host.querySelector("[data-record-state] section")!;
    expect(document.getElementById(state.getAttribute("aria-labelledby")!)?.textContent).toBe("Stanje zapisa");
    expect(state.compareDocumentPosition(host.querySelectorAll("h2")[2]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const text = host.textContent ?? "";
    expect(text).toContain("Isti sažetak vide student i nastavnik.");
    expect(text).toContain("20. 10. 2026. u 18:05");
    expect(text).toContain("2 sesije");
    expect(text).toContain("Raspon praznine nije uračunat.");
    expect(text).toContain("2 h 55 min");
    expect(text).toContain("28. 10. 2026. u 10:50, poslano na pregled");
    expect(text).toContain("5. 11. 2026. u 21:14, predano");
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
    expect(host.textContent).not.toContain("Raspon praznine nije uračunat.");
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
    expect(Array.from(host.querySelectorAll('a[href^="/w/reprodukcija"]'), a => a.getAttribute("href"))).toEqual([
      // The bar's own "Reprodukcija", then each session.
      "/w/reprodukcija?iz=summary",
      "/w/reprodukcija?iz=summary&sesija=2026-10-20T16%3A05%3A00.000Z",
      "/w/reprodukcija?iz=summary&sesija=2026-10-28T08%3A30%3A00.000Z",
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

  it("offers the jump only for an anchor the map reports", async () => {
    const host = await show(fakeN10Port(), new Set(["pv-paste-1"]));
    expect([...host.querySelectorAll("section a")].map((b) => b.textContent)).toEqual(["Prikaži mjesto u radu"]);
  });
});
