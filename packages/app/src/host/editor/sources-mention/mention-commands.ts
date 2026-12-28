// ED-CIJELI: the "/" commands that open a dialog or panel elsewhere on the work page, offered only while a host answers.
import { dialogOffered, requestDialog } from "../../../../../../src/components/editor/commands/dialog-request";
import { requestWorkCompare, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event";
import type { Command } from "../../../../../../src/components/editor/triggers/items";
import type { SlashCommands } from "../slash-commands";
import { requestToolbarAction, toolbarActionOffered, type ToolbarPaletteRequest } from "../toolbar/palette-request";

// Each mount owns a distinct offer. A palette may run after the page has changed.
const origins = new WeakMap<object, () => void>();

export function offerWorkOrigin(editor: object, open: () => void): () => void {
  const run = () => { if (origins.get(editor) === run) open(); };
  origins.set(editor, run);
  return () => { if (origins.get(editor) === run) origins.delete(editor); };
}

export const workOriginOf = (editor: object) => origins.get(editor);

/** NAR-7: the inserts of Umetni that the toolbar answers for, as the command palette asks for them. */
const TOOLBAR_COMMANDS = {
  poveznica: "link", formula: "formula", uretku: "inlineFormula", kemija: "chem", kôd: "codeBlock", znak: "characters",
  prijelom: "pageBreak", sadržaj: "sheetToc", dijelovi: "workParts", naslovnica: "cover",
} as const satisfies Partial<Record<Command, ToolbarPaletteRequest>>;
type ToolbarCommand = keyof typeof TOOLBAR_COMMANDS;

/** Read when the menu opens, not when the host renders: the toolbar's offers change without a render here. */
function toolbarCommands(): { readonly [K in ToolbarCommand]?: () => void } {
  const commands = {};
  for (const id of Object.keys(TOOLBAR_COMMANDS) as ToolbarCommand[]) {
    const name = TOOLBAR_COMMANDS[id];
    Object.defineProperty(commands, id, { enumerable: true, get: () => toolbarActionOffered(name) ? () => { requestToolbarAction(name); } : undefined });
  }
  return commands;
}

export function mentionCommands(offered: SlashCommands, openOrigin?: () => void) {
  return Object.assign(toolbarCommands(), {
    ...offered,
    ...(openOrigin ? { podrijetlo: openOrigin } : {}),
    // Prototype "/fakultet", "/sastavnice": both open the work's rules dialog while a host offers it.
    ...(dialogOffered("rules") ? { fakultet: () => { requestDialog("rules"); }, sastavnice: () => { requestDialog("rules"); } } : {}),
    // "/predaje" opens the comparison of two submissions (ED-OGL-26), answered by the page's history host.
    ...(workHistoryOffered() ? { predaje: () => { requestWorkCompare(); } } : {}),
  });
}