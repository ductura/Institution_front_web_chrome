// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";

import { PanelChanges } from "./PanelChanges";
import type { ChangeGroup } from "./panel-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const accessibleNames = (buttons: readonly HTMLButtonElement[]) => {
  axe.setup(document);
  try { return buttons.map((button) => axe.commons.text.accessibleText(button)); }
  finally { axe.teardown(); }
};

describe("change row accessible names", () => {
  it("includes the visible session and currently displayed index, and describes the complete group separately", () => {
    const groups: ChangeGroup[] = [
      { first: 3, last: 7, kind: "type", blockId: "paragraph-a", session: 2, removed: "", inserted: "Ogledno" },
      { first: 9, last: 9, kind: "paste", blockId: "paragraph-a", session: null, removed: "", inserted: " tekst" },
      { first: 10, last: 10, kind: "replace", blockId: "paragraph-a", session: 3, removed: "tekst", inserted: "zapis",
        annotation: "Vraćena verzija 1 kao verzija 4; Prihvaćen prijedlog nastavnika" },
    ];
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const onJump = vi.fn();
    const render = (current: number | null) => act(() => root!.render(h(PanelChanges, { groups, current, paragraphs: new Map(),
      ordinalAt: () => 1, peek: false, onPeek: () => {}, onJump, onRepeat: () => {} })));
    render(4);
    const buttons = [...host.querySelectorAll<HTMLButtonElement>("button[aria-description]")];
    expect(buttons.every((button) => !button.hasAttribute("aria-label"))).toBe(true);
    const names = accessibleNames(buttons);
    expect(names[0]).toMatch(/^Upisano u Ducturi\s+Odlomak 1, Sesija 2\s+4$/);
    expect(names[1]).toMatch(/^Lijepljenje\s+Odlomak 1\s+9$/);
    expect(names[2]).toContain("Vraćena verzija 1 kao verzija 4; Prihvaćen prijedlog nastavnika");
    expect(names[2]).toMatch(/Odlomak 1, Sesija 3\s+10$/);
    expect(buttons[0]!.getAttribute("aria-description")).toBe("Upisano u Ducturi, Odlomak 1, Sesija 2, promjene 3 do 7");
    expect(buttons[0]!.querySelector("small")!.textContent).toBe("Odlomak 1, Sesija 2");
    expect(buttons[0]!.lastElementChild!.textContent).toBe("4");
    act(() => buttons[0]!.click());
    expect(onJump).toHaveBeenCalledWith(3);
    render(null);
    const grouped = host.querySelector<HTMLButtonElement>("button[aria-description]")!;
    expect(accessibleNames([grouped])[0]).toMatch(/^Upisano u Ducturi\s+Odlomak 1, Sesija 2\s+3–7$/);
    expect(grouped.lastElementChild!.textContent).toBe("3–7");
  });
});
