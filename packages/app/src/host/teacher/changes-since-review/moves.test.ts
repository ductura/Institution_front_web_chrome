// @vitest-environment jsdom
// V11-PREMJESTENO-WEB: a block the server reports as moved is shown as moved (from → to), not as
// removed plus added. Invented text only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vitest";

import ChangesSinceReview from "./ChangesSinceReview";
import { changeItems, otherMoves, type ChangesSnapshot, type ReviewBlock } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const moved = (change: "removed" | "added"): ReviewBlock => ({ kind: "paragraph", text: "Izmišljeni premješteni odlomak.", change });

// Reviewed version: [Uvod, P, A]; current: [Uvod, A, Metoda, P]. P moved from position 1 to 3.
const SNAPSHOT: ChangesSnapshot = {
  reviewedRevision: 2, currentRevision: 4, changed: true,
  blocks: [
    { kind: "heading", level: 2, text: "Uvod", change: "unchanged" },
    moved("removed"),
    { kind: "paragraph", text: "Izmišljeni odlomak A.", change: "unchanged" },
    { kind: "heading", level: 2, text: "Metoda", change: "added" },
    moved("added"),
  ],
  moves: [
    { nodeId: "p1", state: "moved", from: { position: 1, heading: "Uvod" }, to: { position: 3, heading: "Metoda" } },
    { nodeId: "a1", state: "changed", from: { position: 2, heading: "Uvod" }, to: { position: 1, heading: "Uvod" } },
  ],
};

describe("moved blocks in the change review", () => {
  it("pairs the removed and the added half of a moved block, keeping every block in the server's order", () => {
    const items = changeItems(SNAPSHOT);
    expect(items.map((item) => item.block)).toEqual(SNAPSHOT.blocks);
    expect(items.map((item) => item.change)).toEqual(["unchanged", "movedFrom", "unchanged", "added", "movedTo"]);
    expect(items.map((item) => item.label)).toEqual(["Bez promjene", "Premješteno odavde", "Bez promjene", "Dodano", "Premješteno"]);
    expect(items[1]!.move).toBe(SNAPSHOT.moves![0]);
    expect(items[4]!.move).toBe(SNAPSHOT.moves![0]);
    // The changed entry is not in the list as a move, so it stays in the summary below it.
    expect(otherMoves(SNAPSHOT, items)).toEqual([SNAPSHOT.moves![1]]);
  });

  it("guesses no move: positions that miss, other content or a changed state stay as the server gave them", () => {
    const plain = (snapshot: ChangesSnapshot) => changeItems(snapshot).map((item) => item.change);
    const base = ["unchanged", "removed", "unchanged", "added", "added"];
    const first = SNAPSHOT.moves![0]!;
    expect(plain({ ...SNAPSHOT, moves: [{ ...first, to: { position: 2, heading: "Metoda" } }] })).toEqual(base);
    expect(plain({ ...SNAPSHOT, moves: [{ ...first, state: "changed" }] })).toEqual(base);
    expect(plain({ ...SNAPSHOT, moves: undefined })).toEqual(base);
    const blocks = [...SNAPSHOT.blocks];
    blocks[4] = { kind: "paragraph", text: "Izmišljeni drugi odlomak.", change: "added" };
    expect(plain({ ...SNAPSHOT, blocks })).toEqual(base);
  });

  // The blocks and moves below are what SRV's diffStructuredBlocks and moveSummary give for these
  // versions: on a tie both keep the later block in place, so the moved half is the one removed.
  it("pairs a plain swap [A, B] → [B, A] and a move to the end [A, B, C] → [B, C, A]", () => {
    const p = (text: string, change: "removed" | "added" | "unchanged"): ReviewBlock => ({ kind: "paragraph", text, change });
    const at = (position: number) => ({ position, heading: "" });
    const base = { reviewedRevision: 1, currentRevision: 2, changed: true };
    const swap: ChangesSnapshot = {
      ...base, blocks: [p("A", "removed"), p("B", "unchanged"), p("A", "added")],
      moves: [{ nodeId: "a", state: "moved", from: at(0), to: at(1) }],
    };
    expect(changeItems(swap).map((item) => item.change)).toEqual(["movedFrom", "unchanged", "movedTo"]);
    const toEnd: ChangesSnapshot = {
      ...base, blocks: [p("A", "removed"), p("B", "unchanged"), p("C", "unchanged"), p("A", "added")],
      moves: [{ nodeId: "a", state: "moved", from: at(0), to: at(2) }],
    };
    expect(changeItems(toEnd).map((item) => item.change)).toEqual(["movedFrom", "unchanged", "unchanged", "movedTo"]);
    expect(otherMoves(toEnd, changeItems(toEnd))).toEqual([]);
  });

  beforeEach(() => { document.body.innerHTML = ""; });

  it("shows the moved block once, at its new place, with where it was; the old place only points there", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    act(() => { root.render(createElement(ChangesSinceReview, { documentId: "d1", port: { read: async () => ({ kind: "ready" as const, snapshot: SNAPSHOT }) } })); });
    await act(async () => { host.querySelector("button")!.click(); });
    await act(async () => {});
    const from = host.querySelector('[data-change="movedFrom"]')!;
    const to = host.querySelector('[data-change="movedTo"]')!;
    // DIZ-KARTICE-PROMJENE: the block reads first, its state after it.
    expect(from.textContent).toBe("Sada je na mjestu: Metoda, mjesto 4. Premješteno odavde");
    expect(to.textContent).toBe("Izmišljeni premješteni odlomak.Prije je bilo na mjestu: Uvod, mjesto 2. Premješteno");
    expect(host.textContent!.split("Izmišljeni premješteni odlomak.").length - 1).toBe(1);
    expect(host.querySelector("[data-change=removed]")).toBeNull();
    const summary = host.querySelector('section[aria-label="Premještaji i izmjene"]')!;
    // DIZ-KARTICE-PROMJENE: one card per move, its kind as the title and the two places on the line under it.
    const cards = [...summary.querySelectorAll('ul[aria-label="Premještaji i izmjene"] > li')];
    expect(cards.map((card) => card.textContent)).toEqual(["IzmijenjenoUvod, mjesto 3 → Uvod, mjesto 2"]);
    expect(summary.textContent).not.toContain("Premješteno");
    act(() => root.unmount());
  });
});
