// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { hideLoneSeparators } from "./toolbar-separators";

afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

function row(markup: string): { row: HTMLElement; wrap: HTMLElement } {
  document.body.innerHTML = `<div data-student-tools>${markup}</div>`;
  const row = document.querySelector<HTMLElement>("[data-student-tools]")!;
  const wrap = row.querySelector<HTMLElement>("[data-wrap]") ?? document.createElement("div");
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
    return (this.hidden ? [] : [{}]) as unknown as DOMRectList;
  });
  return { row, wrap };
}

const hiddenSeparators = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>("[data-tool-sep][data-orphan]")].map((el) => el.id);

describe("toolbar separators", () => {
  it("hides leading, empty and trailing separators without counting folded or hidden tools", () => {
    const mounted = row(`
      <span data-tool-sep id="leading"></span>
      <div data-wrap><div role="toolbar"><button>Stil</button></div></div>
      <span data-tool-sep id="between"></span><button>Navod</button>
      <span data-tool-sep id="trailing"></span><button data-folded>Komentar</button>
      <span data-tool-sep id="empty"></span><button hidden>Pronađi</button>
      <span data-toolbar-spacer></span><button>Više</button>
      <span data-tool-sep id="after-spacer"></span>`);

    hideLoneSeparators(mounted.row, mounted.wrap);

    expect(hiddenSeparators(mounted.row)).toEqual(["leading", "trailing", "empty"]);
  });

  it("counts visible counters individually and restores separators when folded tools return", () => {
    const mounted = row(`
      <div data-wrap><div role="toolbar"><button hidden>Stil</button></div></div>
      <span data-tool-sep id="no-writing-tool"></span>
      <div data-counters><button hidden>Komentari</button><button>Izvori</button></div>
      <span data-tool-sep id="trailing"></span><button id="returning" data-folded>Navod</button>
      <span data-toolbar-spacer></span>`);

    hideLoneSeparators(mounted.row, mounted.wrap);
    expect(hiddenSeparators(mounted.row)).toEqual(["no-writing-tool", "trailing"]);

    mounted.row.querySelector("#returning")!.removeAttribute("data-folded");
    mounted.wrap.querySelector("button")!.hidden = false;
    hideLoneSeparators(mounted.row, mounted.wrap);
    expect(hiddenSeparators(mounted.row)).toEqual([]);
  });

  it("finishes visibility reads before writing any separator display state", () => {
    const mounted = row(`
      <button>Prvi</button><span data-tool-sep id="one"></span>
      <button>Drugi</button><span data-tool-sep id="two"></span>
      <div data-counters><button>Treći</button></div><span data-tool-sep id="three"></span>
      <span data-toolbar-spacer></span>`);
    const events: string[] = [];
    vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(function (this: HTMLElement) {
      events.push("read");
      return [{}] as unknown as DOMRectList;
    });
    const toggle = HTMLElement.prototype.toggleAttribute;
    vi.spyOn(HTMLElement.prototype, "toggleAttribute").mockImplementation(function (this: HTMLElement, name: string, force?: boolean) {
      events.push("write");
      return toggle.call(this, name, force);
    });

    hideLoneSeparators(mounted.row, mounted.wrap);

    expect(events).toEqual(["read", "read", "read", "write", "write", "write"]);
    expect(hiddenSeparators(mounted.row)).toEqual(["three"]);
  });
});
