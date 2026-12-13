// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { WorkMapList, WorkMapRail, type WorkMark } from "./WorkMap";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const marks: WorkMark[] = [
  { n: "1", kind: "q", top: 100, quote: "prvi susret s politikom" },
  { n: "2", kind: "must", top: 700, quote: "ne mogu poopćiti" },
];

async function mount(node: ReturnType<typeof h>) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => { root.render(node); });
  return { el, done: () => { act(() => root.unmount()); el.remove(); } };
}

describe("work map (NAST-2)", () => {
  it("puts one tick per mark at its share of the paper's height and goes to the comment on click", async () => {
    const go = vi.fn();
    const { el, done } = await mount(h(WorkMapRail, { marks, height: 1000, onGo: go }));
    const items = [...el.querySelectorAll("li")];
    expect(items.map((li) => li.style.top)).toEqual(["10%", "70%"]);
    await act(async () => { items[1]!.querySelector("button")!.click(); });
    expect(go).toHaveBeenCalledWith("2");
    done();
  });
  it("draws no rail without marks", async () => {
    const { el, done } = await mount(h(WorkMapRail, { marks: [], height: 1000, onGo: () => undefined }));
    expect(el.querySelector("ol")).toBeNull();
    done();
  });
  it("lists the marks with a legend of the kinds present, or says there are none", async () => {
    const go = vi.fn();
    const full = await mount(h(WorkMapList, { marks, onGo: go }));
    expect(full.el.querySelectorAll("li")).toHaveLength(2);
    expect(full.el.textContent).toContain("prvi susret s politikom");
    expect(full.el.textContent).toContain("Obavezno");
    expect(full.el.textContent).not.toContain("Pohvala");
    full.done();
    const empty = await mount(h(WorkMapList, { marks: [], onGo: go }));
    expect(empty.el.textContent).toContain("Rad još nema označenih mjesta.");
    empty.done();
  });
});
