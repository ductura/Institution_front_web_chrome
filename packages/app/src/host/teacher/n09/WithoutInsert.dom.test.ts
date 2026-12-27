// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { WithoutBar } from "./WithoutInsert";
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
