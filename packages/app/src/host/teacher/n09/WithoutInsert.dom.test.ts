// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { lineageOf } from "./text-lineage";
import { WithoutBar, WithoutChoice } from "./WithoutInsert";
import { withoutMessages as t } from "./without.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it.each([true, false])("describes the hypothetical sheet with remaining text = %s", hasText => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onBack = vi.fn();
  try {
    act(() => root.render(h(WithoutBar, { change: 3, hasText, onBack })));
    const status = host.querySelector("[role=status]")!;
    expect(status.textContent).toContain(t.imagined(3));
    expect(status.textContent).toContain(hasText ? t.later : t.empty);
    expect(status.textContent).not.toContain(hasText ? t.empty : t.later);
    const back = host.querySelector("button")!;
    expect(document.activeElement).toBe(back);
    act(() => back.click());
    expect(onBack).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("hides the recovered insertion and still lets the reader choose a later one", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onPick = vi.fn();
  const recovered = "U vrtu raste stablo. Procvjetalo je.";
  const later = " Danas smo zalili voćke u vrtu.";
  const reports = [{ before: 5, last: 7 }];
  const lineage = (at: number) => lineageOf(new Map([["a", [
    { entry: "change", index: 7, kind: "structure", source: "unattributed", before: null, after: recovered, removed: "", inserted: "" },
    { entry: "change", index: 8, kind: "insert", source: "paste", before: recovered, after: recovered + later, removed: "", inserted: later },
  ]]]), at);
  try {
    act(() => root.render(h(WithoutChoice, { id: "a", lineage: lineage(7), reports, onPick })));
    expect(host.querySelector("button")).toBeNull();
    act(() => root.render(h(WithoutChoice, { id: "a", lineage: lineage(8), reports, onPick })));
    act(() => host.querySelector("button")!.click());
    expect(host.textContent).not.toContain(recovered);
    expect(host.textContent).toContain(later.trim());
    act(() => host.querySelectorAll("button")[1]!.click());
    expect(onPick).toHaveBeenCalledWith(8);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
