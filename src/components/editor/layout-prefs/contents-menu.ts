"use client";

// The student work's side buttons, named and placed as in the sample (public/ogledni-rad: workspace.js head and tool row,
// mobile.css 1090 px). Between the phone and the contents column's width the top bar, not the tool row, opens the contents.
import { createContext } from "react";

export const studentSidesHr = {
  /** The top bar's button that opens the contents as a drawer. */
  menu: "Sadržaj i alati",
  contents: "Prikaži ili sakrij sadržaj",
  tools: "Prikaži ili sakrij alate",
} as const;

export type ContentsMenu = { readonly open: boolean; readonly toggle: () => void };

/**
 * Not null only where the top bar has to draw the contents button itself: a student's own work from 761 to 1090 px. On a
 * phone the layout draws the button at the bar's start; on a wider window it stands in the tool row.
 */
export const ContentsMenuSlot = createContext<ContentsMenu | null>(null);
