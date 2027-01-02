// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { Dialog } from "./Dialog";
import { returnTarget, trappedIndex } from "./dialog-focus";
import { ToastRegion } from "./Toast";
import { addToast, MAX_TOASTS, removeToast, toastTimeout, TOAST_TIMEOUT_MS, type ToastItem } from "./toast-queue";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

describe("Dialog focus (WEB-04)", () => {
  it("Tab wraps from the last to the first, Shift+Tab from the first to the last", () => {
    expect(trappedIndex(2, 3, false)).toBe(0);
    expect(trappedIndex(0, 3, true)).toBe(2);
    expect(trappedIndex(0, 3, false)).toBe(1);
    expect(trappedIndex(1, 3, true)).toBe(0);
  });

  it("from outside the list enters at the start, or at the end going back", () => {
    expect(trappedIndex(-1, 3, false)).toBe(0);
    expect(trappedIndex(-1, 3, true)).toBe(2);
  });

  it("has nowhere to go without a focusable element", () => {
    expect(trappedIndex(-1, 0, false)).toBe(-1);
  });

  it("gives the focus back to the opener only while it is on the page", () => {
    const previous = { focus: () => undefined } as unknown as Element;
    expect(returnTarget(previous, () => true)).toBe(previous);
    expect(returnTarget(previous, () => false)).toBeNull();
    expect(returnTarget(null, () => true)).toBeNull();
  });

  it("leaves Tab and cancel to the focused nested dialog", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const closeOuter = vi.fn();
    const closeInner = vi.fn();
    try {
      await act(async () => root.render(
        <Dialog open title="Vanjski" onClose={closeOuter}>
          <Dialog open title="Unutarnji" onClose={closeInner}>
            <button type="button">Prvi</button>
            <button type="button">Drugi</button>
          </Dialog>
        </Dialog>,
      ));
      const inner = host.querySelector("dialog dialog")!;
      const [first, second] = inner.querySelectorAll("button");
      first!.focus();
      first!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }));
      expect(document.activeElement).toBe(second);

      const cancel = new Event("cancel", { cancelable: true });
      inner.dispatchEvent(cancel);
      expect(cancel.defaultPrevented).toBe(true);
      expect(closeInner).toHaveBeenCalledOnce();
      expect(closeOuter).not.toHaveBeenCalled();
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });

  it("renders nothing while closed", () => {
    expect(renderToStaticMarkup(<Dialog open={false} title="Odjava" onClose={() => undefined} />)).toBe("");
  });

  it("is named by its title and shows an error as an alert", () => {
    const html = renderToStaticMarkup(
      <Dialog open title="Odjava" onClose={() => undefined} error="Odjava nije uspjela." actions={<button type="button">Ostani</button>}>
        <p>Tekst</p>
      </Dialog>,
    );
    const id = /<h2 id="([^"]+)"/.exec(html)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`aria-labelledby="${id}"`);
    expect(html).toMatch(/<p role="alert"[^>]*>Odjava nije uspjela\.<\/p>/);
    expect(html).toContain("Ostani");
  });

  it("NF-3 PR-18: a modal dialog says so with aria-modal; an inline one does not", () => {
    expect(renderToStaticMarkup(<Dialog open title="Predati rad?" onClose={() => undefined} />)).toContain('aria-modal="true"');
    expect(renderToStaticMarkup(<Dialog open modal={false} title="Predati rad?" onClose={() => undefined} />)).not.toContain("aria-modal");
  });
});

describe("Toast (WEB-04)", () => {
  const item = (id: number, tone: ToastItem["tone"] = "neutral"): ToastItem => ({ id, text: `Poruka ${id}`, tone });

  it("keeps at most MAX_TOASTS, dropping the oldest", () => {
    let list: ToastItem[] = [];
    for (let id = 1; id <= MAX_TOASTS + 2; id++) list = addToast(list, item(id));
    expect(list.map((t) => t.id)).toEqual([3, 4, 5]);
    expect(removeToast(list, 4).map((t) => t.id)).toEqual([3, 5]);
  });

  it("lets a neutral toast leave by itself and keeps an error until it is closed", () => {
    expect(toastTimeout("neutral")).toBe(TOAST_TIMEOUT_MS);
    expect(toastTimeout("error")).toBeNull();
  });

  it("has both live regions on the page before any message", () => {
    const html = renderToStaticMarkup(<ToastRegion toasts={[]} onDismiss={() => undefined} label="Obavijesti" closeLabel="Zatvori" />);
    expect(html).toContain('aria-label="Obavijesti"');
    expect(html).toMatch(/role="status" aria-live="polite"/);
    expect(html).toMatch(/role="alert" aria-live="assertive"/);
  });

  it("puts an error in the alert region and a neutral message in the status region", () => {
    const html = renderToStaticMarkup(
      <ToastRegion toasts={[item(1), item(2, "error")]} onDismiss={() => undefined} label="Obavijesti" closeLabel="Zatvori" />,
    );
    const status = /role="status"[^>]*>(.*?)<\/div><div role="alert"/.exec(html)?.[1] ?? "";
    expect(status).toContain("Poruka 1");
    expect(status).not.toContain("Poruka 2");
    expect(html.split('role="alert"')[1]).toContain("Poruka 2");
    expect(html.match(/aria-label="Zatvori" data-dismiss=/g)).toHaveLength(2);
  });
});
