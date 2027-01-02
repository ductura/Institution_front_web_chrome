// @vitest-environment jsdom
// The account centre that does not arrive from the network says so, asks again, and can be closed.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterAll, expect, it, vi } from "vitest";

import { LazyAccountCenter } from "./LazyAccountCenter";

const calls = vi.hoisted(() => ({ count: 0 }));
vi.mock("./AccountCenter", () => ({
  get AccountCenter() {
    if (++calls.count === 1) throw new Error("offline");
    return () => <p>account centre</p>;
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const modal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const dismiss = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) { this.open = true; } });
Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: vi.fn() });
afterAll(() => {
  for (const [key, d] of [["showModal", modal], ["close", dismiss]] as const) {
    if (d) Object.defineProperty(HTMLDialogElement.prototype, key, d);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });
const text = { centerFailed: "did not load", retry: "again", close: "shut" };

it("says that it did not load, can be closed, and loads on retry", async () => {
  const close = vi.fn();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const press = (label: string) => act(() => { [...host.querySelectorAll("button")].find((b) => b.textContent === label)?.click(); });
  act(() => root.render(<LazyAccountCenter text={text} name="Osoba" role="Student" profile={{ href: "/profil", label: "Profil" }} links={[]} preview close={close} />));
  await settle();
  expect(host.textContent).toContain(text.centerFailed);
  press(text.close);
  expect(close).toHaveBeenCalledTimes(1);
  press(text.retry);
  await settle();
  expect(host.textContent).toBe("account centre");
  act(() => root.unmount());
});
