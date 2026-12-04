// @vitest-environment jsdom
// Review fixes: the note fields follow the selected mark; advice-only clicks belong to HintsHost.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { MarkActions, marksForClick } from "./MarksHost";
import { advicePlaces, placesAt, type Place } from "./marks-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const holeA: Place = { kind: "hole", level: 1, name: "Za provjeru", from: 6, to: 9 };
const holeB: Place = { kind: "hole", level: 1, name: "Za provjeru", from: 40, to: 43 };

describe("hole note fields", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

  it("show the note of the newly selected mark and save it for that mark", () => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const saved: string[] = [];
    const render = (place: Place, note: string) => act(() => {
      root?.render(h(MarkActions, {
        place, more: false, editable: true, onNext: () => {}, onRemove: () => {}, onLink: () => {},
        holeNote: { initial: { note, link: "" }, keepable: true, onSave: (n) => { saved.push(`${place.from}:${n.note}`); return true; } },
      }));
    });
    render(holeA, "provjeriti godinu");
    expect(host.querySelector("textarea")?.value).toBe("provjeriti godinu");
    render(holeB, "provjeriti stranicu");
    expect(host.querySelector("textarea")?.value).toBe("provjeriti stranicu");
    act(() => { host.querySelector<HTMLButtonElement>("button")?.click(); });
    expect(saved).toEqual(["40:provjeriti stranicu"]);
  });
});

describe("click on advice", () => {
  const advice = advicePlaces([{ kind: "claim", from: 0, to: 100 }, { kind: "long", from: 0, to: 100 }]);

  it("with several overlapping advice ranges opens no marks dialog (HintsHost handles it)", () => {
    expect(placesAt(advice, 10)).toHaveLength(2);
    expect(marksForClick(placesAt(advice, 10))).toEqual([]);
  });

  it("is still listed beside other marks", () => {
    const at = placesAt([...advice, { ...holeA, from: 5, to: 20 }], 10);
    expect(marksForClick(at)).toHaveLength(3);
  });
});
