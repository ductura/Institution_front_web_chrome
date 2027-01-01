"use client";

import type { Editor } from "@tiptap/react";

import { lazyDialog } from "../../../../packages/app/src/host/lazy-part";
import type { ToolCommand } from "./all-tools-logic";

export type AllToolsProps = {
  open: boolean;
  /** The open work: its type and its faculty's rules stand on the small sheet. */
  editor?: Editor | null;
  commands: readonly ToolCommand[];
  /** Runs the chosen command; the window closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

const OpenTools = lazyDialog<AllToolsProps>(() => import("./AllToolsOpen").then((m) => m.OpenTools), true);

/** SVI-ALATI (Daniel 25 Dec 2026): "Svi alati" on the shared PickWindow; what it lists is in all-tools-logic.ts. */
export function AllToolsDialog(props: AllToolsProps) {
  return props.open ? <OpenTools {...props} /> : null;
}
