// @vitest-environment jsdom
// ED-OGL-12: "Promijeni odabir" lists the three case entries as plain rows (the sample's tools.js 'transform'), not as a card grid.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CaseDialog } from "./CaseDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("CaseDialog", () => {
  it("shows the three entries as plain rows and picks one", () => {
    const onPick = vi.fn();
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root!.render(<CaseDialog onPick={onPick} onClose={() => {}} />));
    const list = document.querySelector("[data-case-list]")!;
    expect(list).toBeTruthy();
    const rows = [...list.querySelectorAll<HTMLButtonElement>("button[data-case]")];
    expect(rows.map((r) => r.dataset.case)).toEqual(["caseUp", "caseLow", "caseFirst"]);
    expect(rows[0]!.textContent).toBe("VELIKA SLOVA");
    expect(rows[1]!.textContent).toBe("mala slova");
    expect(rows[2]!.textContent).toBe("Početno veliko slovo");
    act(() => rows[1]!.click());
    expect(onPick).toHaveBeenCalledWith("caseLow");
  });
});
