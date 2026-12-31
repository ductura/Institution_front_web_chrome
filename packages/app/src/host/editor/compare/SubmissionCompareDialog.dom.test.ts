// @vitest-environment jsdom
// ED-OGL-26: "Usporedba predaja": two confirmed submissions, the changed paragraphs and the way between them. Every text is invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createApi } from "@/client/api";
import { offerWorkHistory, WORK_HISTORY_EVENT } from "@/components/editor/commands/work-history-event";
import type { ComparisonApi } from "@/components/editor/diff/comparison-read";
import type { N11Block } from "../../teacher/n11/model";
import { CHANGES_AT_ONCE, SubmissionCompareDialog } from "./SubmissionCompareDialog";
import { changedParagraphs, phrases } from "./submissions";

const p = (change: N11Block["change"], text: string): N11Block => ({ kind: "paragraph", change, text });

describe("the changed paragraphs", () => {
  it("joins changed words with only space between them into one deleted and one added phrase", () => {
    expect(phrases([
      { kind: "same", text: "Vrt je " }, { kind: "removed", text: "vrlo" }, { kind: "added", text: "posve" }, { kind: "same", text: " " },
      { kind: "removed", text: "star" }, { kind: "added", text: "nov" }, { kind: "same", text: "." },
    ])).toEqual([
      { kind: "same", text: "Vrt je " }, { kind: "removed", text: "vrlo star" }, { kind: "added", text: "posve nov" }, { kind: "same", text: "." },
    ]);
  });
  it("loses no text of either submission", () => {
    const parts = [{ kind: "removed", text: "stari" }, { kind: "same", text: " " }, { kind: "removed", text: "mali" }, { kind: "same", text: " vrt" }] as const;
    const joined = phrases(parts);
    expect(joined.filter(({ kind }) => kind !== "added").map(({ text }) => text).join("")).toContain("stari mali");
    expect(joined.map(({ kind }) => kind)).not.toContain("added");
  });
  it("leaves out unchanged and empty paragraphs and keeps the order of the text", () => {
    expect(changedParagraphs([p("unchanged", "Isto."), p("removed", ""), p("unchanged", "I ovo."), p("added", "Novo."), p("unchanged", "Kraj."), p("removed", "Staro.")]))
      .toEqual([[{ kind: "added", text: "Novo." }], [{ kind: "removed", text: "Staro." }]]);
  });
});

describe("the window", () => {
  const DOC = "doc-demo-1", WORK = "zadatak-demo-1";
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const sent = (revision: number, day: number) => ({ kind: "submission", revision, savedMinute: `2026-11-${day}T10:00:00.000Z`, afterDeadline: false });
  const THREE = [sent(9, 28), { kind: "checkpoint", revision: 7, savedMinute: "2026-11-25T10:00:00.000Z" }, sent(5, 20), sent(2, 10)];
  const EDITED = [p("unchanged", "Uvodni odlomak."), p("removed", "Vrt je velik."), p("added", "Vrt je malen."), p("removed", "Ovo odlazi."), p("unchanged", "Kraj.")];
  type Server = { versions?: unknown[] | number; more?: number; state?: unknown; receipt?: () => Response; compare?: (from: number, to: number) => Response };

  let host: HTMLElement;
  let root: Root;
  let requests: { method: string; path: string }[];
  const onClose = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    requests = [];
    onClose.mockReset();
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  const serve = (server: Server) => vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
    requests.push({ method: init?.method ?? (input instanceof Request ? input.method : "GET"), path: url.pathname.replace(/^.*\/v1/, "") + url.search });
    if (url.pathname.endsWith("/versions")) return typeof server.versions === "number" ? json({}, server.versions)
      : json({ versions: server.versions ?? THREE, nextBeforeRevision: server.more ?? null });
    if (url.pathname.endsWith("/submission")) return server.receipt?.() ?? json(server.state ?? { state: "none" });
    if (url.pathname.endsWith("/compare")) {
      const [from, to] = [Number(url.searchParams.get("from")), Number(url.searchParams.get("to"))];
      return server.compare?.(from, to) ?? json({ from, to, blocks: EDITED });
    }
    return json({}, 503);
  });
  const open = async (server: Server, props: { replayHref?: string } = {}) => {
    serve(server);
    const client = ((...args: Parameters<ComparisonApi>) => (createApi() as (...a: unknown[]) => unknown)(...args)) as ComparisonApi;
    await act(async () => { root.render(createElement(SubmissionCompareDialog, { client, documentId: DOC, assignmentId: WORK, onClose, ...props })); });
    await settle();
  };
  const selects = () => [...host.querySelectorAll("select")];
  const names = (select: HTMLSelectElement) => [...select.options].map(({ text }) => text.replace(/,.*/, ""));
  const pick = async (select: HTMLSelectElement, value: string) => {
    await act(async () => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
  };
  const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
  const press = (name: string) => act(async () => { button(name)!.click(); });
  const place = () => host.querySelector("b[role=status]")?.textContent;
  const compared = () => requests.filter(({ path }) => path.includes("/compare")).map(({ path }) => path.split("?")[1]);

  it("compares the last two submissions and offers only a later one as Poslije", async () => {
    await open({});
    expect(host.querySelector("h2")?.textContent).toBe("Usporedba predaja");
    expect([...host.querySelectorAll("label > span")].map((el) => el.textContent)).toEqual(["Prije", "Poslije"]);
    expect(names(selects()[0]!)).toEqual(["Predaja 1", "Predaja 2"]);
    expect(selects().map(({ value }) => value)).toEqual(["5", "9"]);
    expect(names(selects()[1]!)).toEqual(["Predaja 3"]);
    await pick(selects()[0]!, "2");
    expect(names(selects()[1]!)).toEqual(["Predaja 2", "Predaja 3"]);
    await pick(selects()[1]!, "5");
    expect(compared()).toEqual(["from=5&to=9", "from=2&to=9", "from=2&to=5"]);
    // Moving "Prije" past "Poslije" never asks for a reversed pair.
    await pick(selects()[0]!, "5");
    expect(compared().at(-1)).toBe("from=5&to=9");
    // The window only reads.
    expect(new Set(requests.map(({ method }) => method))).toEqual(new Set(["GET"]));
  });

  it("lists the changed paragraphs with the deleted and added words and moves between them", async () => {
    await open({});
    const rows = () => [...host.querySelectorAll("ol > li")];
    expect(rows().map((li) => li.textContent)).toEqual(["Vrt je Uklonjeno: velik Dodano: malen.", "Uklonjeno: Ovo odlazi."]);
    expect(host.textContent).not.toContain("Uvodni odlomak.");
    expect(host.textContent).toContain("Dodano 1 riječ, uklonjeno 3 riječi");
    expect(place()).toBe("Izmjena 1 od 2");
    await press("Sljedeća izmjena");
    expect(place()).toBe("Izmjena 2 od 2");
    expect(rows().map((li) => li.getAttribute("aria-current"))).toEqual([null, "true"]);
    await press("Sljedeća izmjena");
    expect(place()).toBe("Izmjena 1 od 2");
    await press("Prethodna izmjena");
    expect(place()).toBe("Izmjena 2 od 2");
  });

  it("opens the two whole sheets side by side", async () => {
    await open({});
    await press("Dva lista usporedo");
    const side = host.querySelector("dialog dialog")!;
    expect(side.textContent).toContain("Uvodni odlomak.");
    expect(side.textContent).toContain("Predaja 2");
  });

  it("draws a long comparison in parts and still reaches every change", async () => {
    const total = CHANGES_AT_ONCE * 2 + 1;
    const blocks = Array.from({ length: total }, (_, i) => [p("added", `Novi odlomak ${i + 1}.`), p("unchanged", "Isto.")]).flat();
    await open({ compare: (from, to) => json({ from, to, blocks }) });
    expect(host.querySelectorAll("ol > li")).toHaveLength(CHANGES_AT_ONCE);
    await press(`Prikaži izmjene ${CHANGES_AT_ONCE + 1} do ${CHANGES_AT_ONCE * 2}`);
    expect(place()).toBe(`Izmjena ${CHANGES_AT_ONCE + 1} od ${total}`);
    expect(host.querySelector("li[aria-current]")?.textContent).toContain(`Novi odlomak ${CHANGES_AT_ONCE + 1}.`);
    await press("Prethodna izmjena");
    expect(host.querySelector("li[aria-current]")?.textContent).toContain(`Novi odlomak ${CHANGES_AT_ONCE}.`);
    await press("Sljedeća izmjena");
    await press(`Prikaži izmjenu ${total}`);
    expect(host.querySelectorAll("ol > li")).toHaveLength(1);
  });

  it("says when the text is the same", async () => {
    await open({ compare: (from, to) => json({ from, to, blocks: [p("unchanged", "Isto.")] }) });
    expect(host.textContent).toContain("Nema razlika u tekstu odlomaka.");
    expect(button("Sljedeća izmjena")).toBeUndefined();
  });

  it("with fewer than two submissions leads to the history and the replay", async () => {
    const asked = vi.fn();
    document.addEventListener(WORK_HISTORY_EVENT, asked);
    const withdraw = offerWorkHistory();
    await open({ versions: [sent(5, 20)] }, { replayHref: "/r" });
    expect(host.querySelector("h2")?.textContent).toBe("Usporedba");
    expect(host.textContent).toContain("Za usporedbu su potrebne dvije poslane verzije.");
    expect(selects()).toEqual([]);
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/r");
    await press("Povijest rada");
    await settle();
    expect(onClose).toHaveBeenCalledOnce();
    expect(asked).toHaveBeenCalledOnce();
    withdraw();
    document.removeEventListener(WORK_HISTORY_EVENT, asked);
  });

  it("leaves out a submission that still waits for its receipt, and says so", async () => {
    const state = { state: "ceka", revision: 9, requestedAt: "2026-11-28T10:00:00.123456Z" };
    await open({ state });
    expect(host.textContent).toContain("Zadnja predaja je u obradi.");
    expect(compared()).toEqual(["from=2&to=5"]);
    expect(selects().flatMap(names)).toEqual(["Predaja 1", "Predaja 2"]);
  });

  it("stops before comparing when the receipt check says the session ended", async () => {
    await open({ receipt: () => json({}, 401) });
    expect(compared()).toEqual([]);
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Sesija je istekla. Prijavite se ponovno.");
    expect(button("Pokušaj ponovno")).toBeUndefined();
  });

  it.each([
    ["not found", () => json({}, 404)],
    ["unavailable", () => json({}, 503)],
    ["malformed", () => json({ state: "ceka" })],
    ["offline", () => { throw new TypeError("offline"); }],
  ] as const)("waits for a successful receipt check on retry (%s)", async (_, failure) => {
    let broken = true;
    await open({ receipt: () => broken ? failure() : json({ state: "ceka", revision: 9, requestedAt: "2026-11-28T10:00:00.123456Z" }) });
    expect(compared()).toEqual([]);
    expect(selects()).toHaveLength(0);
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Verzije se nisu učitale.");
    broken = false;
    await press("Pokušaj ponovno");
    await settle();
    expect(compared()).toEqual(["from=2&to=5"]);
    expect(host.textContent).toContain("Zadnja predaja je u obradi.");
  });

  it("asks nothing more once two submissions are not confirmed", async () => {
    await open({ versions: [sent(9, 28), sent(5, 20)], state: { state: "ceka", revision: 9, requestedAt: "2026-11-28T10:00:00.123456Z" } });
    expect(host.textContent).toContain("Zadnja predaja je u obradi.");
    expect(host.textContent).toContain("Za usporedbu su potrebne dvije poslane verzije.");
    expect(compared()).toEqual([]);
  });

  it("keeps the choice when a submission cannot be read, and reads it again on request", async () => {
    let broken = true;
    await open({ compare: (from, to) => broken ? json({}, 503) : json({ from, to, blocks: EDITED }) });
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Usporedba se nije učitala.");
    expect(selects()).toHaveLength(2);
    expect(host.textContent).not.toContain("Nema razlika");
    broken = false;
    await press("Pokušaj ponovno");
    await settle();
    expect(place()).toBe("Izmjena 1 od 2");
  });

  it("does not show an answer for another pair", async () => {
    await open({ compare: () => json({ from: 1, to: 2, blocks: EDITED }) });
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Usporedba se nije učitala.");
    expect(host.querySelector("ol")).toBeNull();
  });

  it("says that the session has ended, for the list and for the comparison", async () => {
    await open({ versions: 401 });
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Sesija je istekla. Prijavite se ponovno.");
    expect(button("Pokušaj ponovno")).toBeUndefined();
    act(() => root.unmount());
    root = createRoot(host);
    await open({ compare: () => json({}, 401) });
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Sesija je istekla. Prijavite se ponovno.");
  });

  it("names the submissions by revision and says so when older versions are not listed", async () => {
    await open({ more: 2 });
    expect(names(selects()[0]!)).toEqual(["Verzija 2", "Verzija 5"]);
    expect(host.textContent).toContain("Prikazane su samo najnovije verzije");
  });
});