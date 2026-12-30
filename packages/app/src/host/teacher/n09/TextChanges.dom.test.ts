// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { TextChanges } from "./TextChanges";
import { textMessages as t } from "./text.messages.hr";
import { momentMessages as m } from "./moment.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps a report across pages, includes gaps before hidden steps and clears the page when closed", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const changes = Array.from({ length: 33 }, (_, i) => ({
    index: i + 1, segment: 0, sequence: i < 29 ? 1 : 2, ...(i === 29 ? { stepsNotReceived: true as const } : {}),
  }));
  const histories = new Map([["a", changes.map(({ index }) => ({
    index, entry: "change" as const, kind: "insert" as const, source: "editor" as const,
    before: "", after: "a", inserted: index === 31 ? "skriveno" : String(index), removed: "",
  }))]]);
  const group = { kind: "type" as const, inserted: "skupina", removed: "", blockId: "a", session: 1 };
  const groups = [{ ...group, first: 1, last: 30 }, { ...group, first: 32, last: 33 }];
  const open = vi.fn();
  try {
    act(() => root.render(h(TextChanges, { changes, histories, groups, gaps: [{ beforeIndex: 31 }, { beforeIndex: 34 }], onOpen: open })));
    const list = host.querySelector("details")!;
    const show = (value: boolean) => act(() => { list.open = value; list.dispatchEvent(new Event("toggle")); });
    const first = () => list.querySelector("li button") as HTMLButtonElement;
    show(true);
    expect(list.querySelectorAll("li")).toHaveLength(30);
    expect(list.textContent).toContain(m.reported([30]));
    act(() => [...list.querySelectorAll("button")].find(b => b.textContent === t.next)!.click());
    expect(list.querySelectorAll("li")).toHaveLength(2);
    expect(list.textContent).toContain(m.reported([30]));
    expect(list.textContent).toContain(m.gap(30));
    expect(list.textContent).toContain(m.gap(33));
    expect(list.textContent).not.toContain("skriveno");
    expect(list.textContent).not.toContain("skupina");
    act(() => first().click());
    expect(open).toHaveBeenCalledWith(first(), 32);
    show(false);
    expect(list.querySelector("ol")).toBeNull();
    show(true);
    expect(first().textContent).toContain(t.open(1));
  } finally { act(() => root.unmount()); }
});
