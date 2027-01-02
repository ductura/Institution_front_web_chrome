// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PickWindow } from "./PickWindow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };

const onRun = vi.fn();
const onClose = vi.fn();
let root: Root;
let host: HTMLElement;
beforeEach(() => { host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.clearAllMocks(); });

const labels = { search: "Traži", placeholder: "Što tražite?", close: "Zatvori", back: "Popis", tabs: "Vrste", empty: "Nema ničega." };
const render = (over: Partial<Parameters<typeof PickWindow>[0]> = {}) => act(() => root.render(
  <PickWindow open title="Izbor" labels={labels} query="" onQuery={vi.fn()} onRun={onRun} onClose={onClose} first="b"
    sections={[{ title: "Prvo", items: [{ id: "a", label: "Alfa", disabled: true, note: "Prvo nešto napišite." }, { id: "b", label: "Beta", keys: "Ctrl+B" }] }]}
    detail={(id) => ({ about: `O ${id}.`, action: "Uzmi", ...(id === "b" ? { rule: "Pravilo.", sheet: <i>List</i> } : {}) })} {...over} />,
));
const press = (key: string) => act(() => { host.querySelector("input")!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });

it("shows the first choice beside the list: its sheet, its rule and one button", () => {
  render();
  const aside = host.querySelector("aside")!;
  expect(aside.textContent).toContain("ListBetaO b.Pravilo.");
  act(() => aside.querySelector<HTMLButtonElement>("[data-pick-run]")!.click());
  expect(onClose).toHaveBeenCalledOnce();
  expect(onRun).toHaveBeenCalledWith("b");
});

it("says why a greyed choice waits, and does not take it", () => {
  render();
  press("ArrowUp");
  const go = host.querySelector<HTMLButtonElement>("[data-pick-run]")!;
  expect(go.disabled).toBe(true);
  expect(document.getElementById(go.getAttribute("aria-describedby")!)!.textContent).toBe("Prvo nešto napišite.");
  press("Enter");
  expect(onRun).not.toHaveBeenCalled();
});

it("without tabs draws none, and says when nothing is listed", () => {
  render({ sections: [], first: undefined, query: "x" });
  expect(host.querySelector('[role="tablist"]')).toBeNull();
  expect(host.querySelector('[role="status"]')!.textContent).toBe("Nema ničega.");
  expect(host.querySelector("aside")).toBeNull();
  press("Enter");
  expect(onRun).not.toHaveBeenCalled();
});

it("is not in the page while closed", () => {
  render({ open: false });
  expect(host.innerHTML).toBe("");
});

it("leads into an entry that is still empty, and takes the item from it once it is filled", async () => {
  const form = <textarea aria-label="Unos" />;
  const detail = (wanting: boolean) => () => ({ action: "Uzmi", aside: "Uz kursor", form, wanting });
  render({ detail: detail(true) });
  press("Enter");
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  const field = host.querySelector("textarea")!;
  expect(document.activeElement).toBe(field);
  expect(onRun).not.toHaveBeenCalled();
  const enter = (init: KeyboardEventInit = {}) => act(() => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, ...init })); });
  enter();
  expect(onRun).not.toHaveBeenCalled();
  render({ detail: detail(false) });
  enter({ isComposing: true });
  expect(onRun).not.toHaveBeenCalled();
  enter();
  expect(onRun).toHaveBeenCalledExactlyOnceWith("b");
  expect(host.querySelector("aside")!.textContent).toContain("BetaUz kursor");
});
it("a delayed pointer preview cannot override a newer keyboard choice", () => {
  vi.useFakeTimers();
  try {
    render({ sections: [{ title: "Alati", items: ["a","b","c"].map(id => ({ id, label: id })) }] });
    const move = new MouseEvent("pointermove", { bubbles: true });
    Object.defineProperties(move, { pointerType: { value: "mouse" }, movementX: { value: 1 } });
    act(() => { host.querySelector('[role="option"]')!.dispatchEvent(move); });
    press("ArrowDown");
    act(() => { vi.advanceTimersByTime(100); });
    press("Enter");
    expect(onRun).toHaveBeenCalledWith("c");
  } finally { vi.useRealTimers(); }
});

it("takes a letter typed on another control into the search field, and leaves a space and a shortcut where they are", () => {
  render({ tabs: [{ id: "t", label: "Sve" }], tab: "t" });
  const field = host.querySelector<HTMLElement>("input")!;
  const type = (from: HTMLElement, key: string, init: KeyboardEventInit = {}) => {
    act(() => { from.focus(); from.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })); });
    return document.activeElement;
  };
  const shut = [...host.querySelectorAll("button")].find((one) => one.getAttribute("aria-label") === "Zatvori")!;
  for (const from of [shut, host.querySelector<HTMLElement>('[role="tab"]')!, host.querySelector<HTMLElement>('[role="tabpanel"]')!]) {
    expect(type(from, "č")).toBe(field);
    expect(type(from, " ")).toBe(from);
    expect(type(from, "c", { ctrlKey: true })).toBe(from);
  }
});
