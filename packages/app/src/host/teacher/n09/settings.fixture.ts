// The settings of the replay window as a reader reaches them: open them, set one row, close them. For tests only.
import { act } from "react";

import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import type { PlaybackMode, Speed } from "./model";

const named = (within: ParentNode, label: string) => within.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
/** A click as a browser makes it: the button has the focus before it is clicked. */
export const press = (button: HTMLElement): void => { act(() => { button.focus(); button.click(); }); };

export function openSettings(host: ParentNode): HTMLElement {
  press(named(host, m.options));
  return host.querySelector<HTMLElement>("#rp-settings")!;
}

/** "Ostalo", the second dialog, opened from the last row of the settings. */
export function openMore(host: ParentNode, settings = openSettings(host)): HTMLElement {
  press(named(settings, `${tm.more}, ${tm.open}`));
  return host.querySelector<HTMLElement>("#rp-more-settings")!;
}

/** The button of a row of "Ostalo", by the words of its row; its name ends with the word on the button itself. */
export const rowButton = (more: ParentNode, label: string): HTMLButtonElement | null =>
  more.querySelector<HTMLButtonElement>(`button[aria-label^="${label}, "]`);

/** What the marks stand for, opened from "Ostalo". */
export function openLegend(host: ParentNode): HTMLElement {
  press(rowButton(openMore(host), m.popLegend)!);
  return host.querySelector<HTMLElement>("#rp-legend")!;
}

export const closeButton = (dialog: ParentNode): HTMLButtonElement => named(dialog, tm.dialogClose);
export function closeSettings(settings: HTMLElement): void { press(closeButton(settings)); }

/** The switch of a settings row, by the words beside it. */
export const switchOf = (settings: HTMLElement, label: string): HTMLInputElement =>
  [...settings.querySelectorAll("label")].find((l) => l.textContent === label)!.querySelector<HTMLInputElement>("input[type=checkbox]")!;

/** One of the few choices of a row, by the row's name and the choice's own words. */
export const choiceOf = (settings: HTMLElement, group: string, text: string): HTMLButtonElement =>
  [...settings.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${group}"] button`)].find((b) => b.textContent === text)!;

/** Turns one switch over and closes the settings; gives back what the switch was before. */
export function flip(host: ParentNode, label: string): boolean {
  const settings = openSettings(host);
  const control = switchOf(settings, label);
  const before = control.checked;
  act(() => control.click());
  closeSettings(settings);
  return before;
}

export function setMode(host: ParentNode, value: PlaybackMode): void {
  const settings = openSettings(host);
  press(choiceOf(settings, tm.mode, m.modes[value]));
  closeSettings(settings);
}

/** Chooses one of the nine speeds in an open "Ostalo". */
export function pickSpeed(more: HTMLElement, speed: Speed): void {
  const all = more.querySelector("select")!;
  act(() => { all.value = String(speed); all.dispatchEvent(new Event("change", { bubbles: true })); });
}

/** Any of the nine speeds, from "Ostalo"; the settings pause the replay. */
export function setSpeed(host: ParentNode, speed: Speed): void {
  const more = openMore(host);
  pickSpeed(more, speed);
  closeSettings(more);
}

/** The speed the bar shows. */
export const barSpeed = (host: ParentNode): string =>
  [...host.querySelectorAll("button")].find((b) => /^Brzina .+ puta$/.test(b.getAttribute("aria-label") ?? ""))!.textContent!;

/** Chooses what is replayed, by the words of its row; the window's own list. */
export function pickScope(host: ParentNode, label: string): void {
  press(host.querySelector<HTMLButtonElement>("[data-rp-scope]")!);
  press([...host.querySelectorAll<HTMLButtonElement>("#rp-scope li button")].find((b) => b.querySelector("b")!.textContent === label)!);
}