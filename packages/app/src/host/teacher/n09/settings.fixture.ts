// The settings of the replay window as a reader reaches them: open them, set one row, close them. For tests only.
import { act } from "react";

import { n09Messages as m } from "./messages.hr";

export function openSettings(host: ParentNode): HTMLElement {
  act(() => host.querySelector<HTMLButtonElement>(`button[aria-label="${m.options}"]`)!.click());
  return host.querySelector<HTMLElement>("#rp-legend")!;
}

export function closeSettings(settings: HTMLElement): void {
  act(() => [...settings.querySelectorAll("button")].find((b) => b.textContent === m.popClose)!.click());
}

/** The switch of a settings row, by the words beside it. */
export const switchOf = (settings: HTMLElement, label: string): HTMLInputElement =>
  [...settings.querySelectorAll("label")].find((l) => l.textContent === label)!.querySelector<HTMLInputElement>("input[role=switch]")!;

/** Turns one switch over and closes the settings; gives back what the switch was before. */
export function flip(host: ParentNode, label: string): boolean {
  const settings = openSettings(host);
  const control = switchOf(settings, label);
  const before = control.checked;
  act(() => control.click());
  closeSettings(settings);
  return before;
}

export function setMode(host: ParentNode, value: string): void {
  const settings = openSettings(host);
  const mode = settings.querySelector<HTMLSelectElement>(`select[aria-label="${m.mode}"]`)!;
  act(() => { mode.value = value; mode.dispatchEvent(new Event("change", { bubbles: true })); });
  closeSettings(settings);
}
