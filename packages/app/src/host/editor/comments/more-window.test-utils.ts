// Test helpers for the card's "⋯" window (MoreWindow): open it, press an entry, pick in a select.
// Daniel 18. 12.: every extra of the Comments card lives in that window, not in the card itself.
import { act } from "react";
import { expect } from "vitest";

import { requestCommentMore } from "./comment-more";

/** Asks the card for its "⋯" window, as the button in the tab head does. */
export const openMore = async () => { await act(async () => { requestCommentMore(); }); };

/** An entry of the window, named by its bold title. */
export const moreEntry = (label: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("dialog button")].find((b) => b.querySelector(":scope > span > b")?.textContent === label);

/** Opens the window and presses the entry; the window closes and what the entry asks for opens. */
export const pressMore = async (label: string) => {
  await openMore();
  const entry = moreEntry(label);
  expect(entry, label).toBeDefined();
  await act(async () => { entry!.click(); });
};

/** The window's select whose label reads `legend`, or null when the window has none. */
export const moreSelect = (legend: string) =>
  ([...document.querySelectorAll("dialog label")].find((l) => l.firstElementChild?.textContent === legend)?.querySelector("select") ?? null) as HTMLSelectElement | null;

/** Opens the window and picks `value` in the select named `legend`. */
export const pickMore = async (legend: string, value: string) => {
  await openMore();
  const select = moreSelect(legend);
  expect(select, legend).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
    select!.dispatchEvent(new Event("change", { bubbles: true }));
  });
};
