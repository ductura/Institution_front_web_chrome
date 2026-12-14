// @vitest-environment jsdom
// STUD-7: the timer dialog of the package ("Vrijeme za pisanje"): idle form, then the running countdown with "Zaustavi".
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TimerDialog } from "./DialogsBHost";
import { dialogsBHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };

const roots: Root[] = [];
afterEach(() => { act(() => { roots.splice(0).forEach((r) => r.unmount()); }); document.body.replaceChildren(); });

async function mount(props: Parameters<typeof TimerDialog>[0]) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => { root.render(createElement(TimerDialog, props)); });
  return document.body;
}
const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent?.includes(label));

describe("TimerDialog", () => {
  it("starts with the chosen minutes and hides the panels by default", async () => {
    const onStart = vi.fn();
    await mount({ open: true, running: false, left: 0, onStart, onStop: vi.fn(), onClose: vi.fn() });
    await act(async () => { button(t.timer.start)!.click(); });
    expect(onStart).toHaveBeenCalledWith(25, true);
  });

  it("shows the countdown and stops it while running", async () => {
    const onStop = vi.fn();
    await mount({ open: true, running: true, left: 754, onStart: vi.fn(), onStop, onClose: vi.fn() });
    expect(document.body.textContent).toContain("12:34");
    await act(async () => { button(t.timer.stop)!.click(); });
    expect(onStop).toHaveBeenCalled();
  });
});