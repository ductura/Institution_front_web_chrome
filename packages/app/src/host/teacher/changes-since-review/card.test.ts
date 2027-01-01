// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import ChangesSinceReview from "./ChangesSinceReview";
import { FAKE_BLOCKS } from "./fake-port";
import { changesMessages as text } from "./messages.hr";
import type { ChangesPort, ChangesRead, ReviewMark } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

const ready = (reviewedRevision: number | null, changed = true): ChangesRead =>
  ({ kind: "ready", snapshot: { reviewedRevision, currentRevision: 5, changed, blocks: FAKE_BLOCKS } });

async function show(port: ChangesPort) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(ChangesSinceReview, { documentId: "d1", port })); });
  await click(text.open);
  return host;
}

async function click(label: string) {
  const button = [...host!.querySelectorAll("button")].find((b) => b.textContent === label);
  if (!button) throw new Error(`no button ${label}`);
  await act(async () => { button.click(); });
}

const buttons = () => [...host!.querySelectorAll("button")].map((b) => b.textContent);

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
});

describe("ChangesSinceReview card (WEB-1704)", () => {
  it("lists every block in the server's order", async () => {
    await show({ read: async () => ready(3) });
    expect([...host!.querySelectorAll("li")].map((li) => [li.dataset.change, li.textContent]))
      .toEqual(FAKE_BLOCKS.map((b) => [b.change, expect.stringContaining(b.text)]));
  });

  it("shows a submitted round, merged table, intact code and one-based move positions", async () => {
    await show({ read: async () => ({ kind: "ready", snapshot: {
      reviewedRevision: 3, currentRevision: 9, fromRevision: 2, toRevision: 5, changed: true,
      blocks: [
        { kind: "codeBlock", change: "removed", text: "prvi\n  drugi", caption: "Primjer", language: "js" },
        { kind: "table", change: "added", header: true, stripes: true, landscape: true,
          title: "Rezultati", source: "Ogledna zbirka", headerFill: "#111111",
          rows: [["Skup", "Mjera"], ["", "Broj"]], merges: [{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }],
          cellFills: [{ row: 1, column: 1, color: "#eeeeee" }],
        },
        { kind: "paragraph", change: "unchanged", text: "Predani tekst." },
      ],
      moves: [
        { nodeId: "m1", state: "moved", from: { position: 0, heading: null }, to: { position: 2, heading: "Metoda" } },
        { nodeId: "m2", state: "changed", from: { position: 4, heading: "Nalazi" }, to: { position: 4, heading: "Nalazi" } },
      ],
    } }) });
    expect(host!.textContent).toContain("Trenutačna verzija: 9.");
    expect(host!.textContent).toContain("Usporedba predanih verzija: 2 – 5.");
    expect([...host!.querySelectorAll("[data-change]")].map((item) => item.getAttribute("data-change")))
      .toEqual(["removed", "added", "unchanged"]);
    expect(host!.querySelector("pre > code")?.textContent).toBe("prvi\n  drugi");
    expect(host!.querySelector("figcaption")?.textContent).toBe("Primjer, js");
    const table = host!.querySelector("table")!;
    expect(table.caption?.textContent).toBe("Rezultati Izvor: Ogledna zbirka");
    expect(table.dataset.striped).toBe("true");
    expect(table.dataset.landscape).toBe("true");
    expect(table.querySelector("th")?.scope).toBe("col");
    expect(table.querySelector("th")?.rowSpan).toBe(2);
    expect(table.querySelector("th")?.style.color).toBe("rgb(255, 255, 255)");
    expect([...table.querySelectorAll("td")].map((cell) => cell.textContent)).toEqual(["Broj"]);
    // DIZ-KARTICE-PROMJENE: each move is a card, its kind as the title and the two places under it.
    expect([...host!.querySelectorAll('ul[aria-label="Premještaji i izmjene"] > li')].map((card) => card.textContent)).toEqual([
      "PremještenoBez naslova poglavlja, mjesto 1 → Metoda, mjesto 3",
      "IzmijenjenoNalazi, mjesto 5 → Nalazi, mjesto 5",
    ]);
  });

  it("carries the table's line style and shows its note under the table", async () => {
    const table = { kind: "table", change: "added", header: true, stripes: false, landscape: false, rows: [["Skup"], ["Broj"]] } as const;
    await show({ read: async () => ({ kind: "ready", snapshot: {
      reviewedRevision: 3, currentRevision: 4, changed: true, moves: [],
      blocks: [{ ...table, lineStyle: "three", note: "Ogledna napomena." }, { ...table }],
    } }) });
    const [lined, plain] = [...host!.querySelectorAll("table")];
    expect(lined!.dataset.lines).toBe("three");
    expect(plain!.hasAttribute("data-lines")).toBe(false);
    expect(host!.querySelectorAll("li p")).toHaveLength(1);
    expect(host!.querySelector("li p")?.textContent).toBe("Ogledna napomena.");
  });

  it("keeps the review dismissible during loading and returns focus to the trigger", async () => {
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const port: ChangesPort = { read: () => new Promise<ChangesRead>(() => {}) };
    await act(async () => {
      root!.render(createElement(ChangesSinceReview, { documentId: "d1", port, triggerContent: text.open }));
    });
    await click(text.open);
    const close = host.querySelector<HTMLButtonElement>('button[aria-label="Zatvori pregled promjena"]')!;
    expect(document.activeElement).toBe(close);
    expect(host.textContent).toContain(text.loading);
    await act(async () => { close.click(); });
    expect(document.activeElement).toBe(host.querySelector("button"));
    expect(host.querySelector("section")).toBeNull();
  });

  it("does not promise a full text when the server does not have a submitted round", async () => {
    await show({ read: async () => ({ kind: "ready", snapshot: {
      reviewedRevision: null, currentRevision: 9, fromRevision: null, toRevision: 5, changed: false, blocks: [], moves: [],
    } }) });
    expect(host!.textContent).toContain(text.noSubmittedRange);
    expect(host!.textContent).not.toContain("Prikazan je cijeli tekst");
    expect(host!.textContent).not.toContain(text.none);
  });

  it("hides the review action when the contract has no route", async () => {
    await show({ read: async () => ready(3) });
    expect(buttons()).not.toContain(text.markReviewed);
  });

  it("says reviewed only after the server confirmed, then reads the server again", async () => {
    let reads = 0;
    let confirm: (mark: ReviewMark) => void = () => {};
    const port: ChangesPort = {
      read: async () => { reads += 1; return reads === 1 ? ready(3) : ready(5, false); },
      markReviewed: () => new Promise<ReviewMark>((resolve) => { confirm = resolve; }),
    };
    await show(port);
    await click(text.markReviewed);
    expect(host!.textContent).not.toContain(text.marked);
    expect(reads).toBe(1);
    await act(async () => { confirm({ kind: "marked", reviewedRevision: 5, reviewedAt: "2026-11-21T10:00:00.000Z" }); });
    expect(host!.textContent).toContain(text.marked);
    expect(reads).toBe(2);
    expect(host!.textContent).toContain(text.none);
  });

  it("marks the shown submitted revision, not the newer current one", async () => {
    const marked: number[] = [];
    await show({
      read: async () => ({ kind: "ready", snapshot: {
        reviewedRevision: 3, currentRevision: 9, fromRevision: 3, toRevision: 5, changed: true, blocks: FAKE_BLOCKS, moves: [],
      } }),
      markReviewed: async (_documentId, seen) => { marked.push(seen); return { kind: "rejected" }; },
    });
    await click(text.markReviewed);
    expect(marked).toEqual([5]);
    expect(host!.textContent).toContain(text.failed);
  });

  it("keeps the list and says so when the server refused the review", async () => {
    let reads = 0;
    await show({ read: async () => { reads += 1; return ready(3); }, markReviewed: async () => ({ kind: "rejected" }) });
    await click(text.markReviewed);
    expect(host!.textContent).toContain(text.failed);
    expect(host!.textContent).not.toContain(text.marked);
    expect(reads).toBe(1);
    expect(host!.querySelectorAll("li")).toHaveLength(FAKE_BLOCKS.length);
  });

  it("r.503: 'Samo promjene' hides unchanged blocks and 'Sljedeća promjena' walks the changed ones", async () => {
    await show({ read: async () => ready(3) });
    const changedCount = FAKE_BLOCKS.filter((b) => b.change !== "unchanged").length;
    const lis = () => [...host!.querySelectorAll("ol li")] as HTMLElement[];
    expect(lis()).toHaveLength(FAKE_BLOCKS.length);
    await act(async () => { (host!.querySelector('input[type="checkbox"]') as HTMLInputElement).click(); });
    expect(lis()).toHaveLength(changedCount);
    expect(lis().every((li) => li.dataset.change !== "unchanged")).toBe(true);
    await click(text.nextChange);
    expect(document.activeElement).toBe(lis()[0]);
    if (changedCount > 1) {
      await click(text.nextChange);
      expect(document.activeElement).toBe(lis()[1]);
    }
  });});
