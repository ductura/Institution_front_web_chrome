// NAR-2: the small line under a tool's name in "Svi alati": its shortcut, or for a grey tool what has to be done first.
import type { ShellShortcutSettings } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import type { ToolCommand } from "./all-tools-logic";
import { editorCommandsHr as text } from "./messages.hr";
import { sampleAHr } from "./sample-a.messages.hr";
import { shortcutHint } from "./shortcut-definitions";

/** The row of the shortcut list (shortcut-definitions.ts) for a command whose id differs from it. */
const ROW: Readonly<Record<string, string>> = {
  bulletItem: "bulletList", "sample:underline": "underline", "sample:link": "link", "sample:pageBreak": "pageBreak",
  "sample:sentenceUp": "moveSentence", "sample:sentenceDown": "moveSentence",
};

/** What a grey tool waits for, said as what to do. */
const FIRST: Readonly<Record<string, string>> = {
  [text.selectedText]: text.allTools.select, [text.commentHint]: text.allTools.select,
  [text.sample.newSchema]: text.allTools.older, [text.sample.addon]: text.allTools.addon, [text.sample.notHere]: text.allTools.notNow, [text.notAvailable]: text.allTools.notNow,
  [text.sample.cursorParagraph]: text.allTools.caret, [sampleAHr.hint.cursor]: text.allTools.caret, [sampleAHr.hint.noHost]: text.allTools.notNow,
  [text.sample.inLink]: text.allTools.inLink, [text.sample.inTable]: text.allTools.inTable,
};

/** What a grey tool waits for where its hint cannot say it: the hint is its shortcut, or the same words stand for every reason. */
const WAITS: Readonly<Record<string, string>> = {
  undo: text.allTools.undo, redo: text.allTools.redo, "sample:role": text.allTools.role,
  "sample:origin": text.allTools.notReady, "sample:duplicate": text.allTools.notReady, "sample:editWork": text.allTools.notReady,
};

/** A hint that is itself a shortcut, or the mark of a menu: no description and no reason. */
const KEYS = /^(?:(?:Ctrl|Cmd|⌘|Ctrl\/⌘|Alt|Shift)\+|Esc$|›$)/u;

/** `line` is shown under the name; `about` is the rest of the hint, for the title and the screen reader. */
export function toolLine(command: ToolCommand, settings: ShellShortcutSettings, mac: boolean): { line?: string; about?: string } {
  const about = command.hint && !KEYS.test(command.hint) ? command.hint : undefined;
  if (command.searchOnly) return { about };
  if (command.hint === "Esc") return { line: "Esc" };
  if (command.disabled) return { line: WAITS[command.id] ?? (about && (FIRST[about] ?? about.charAt(0).toLocaleUpperCase("hr") + about.slice(1))) ?? text.allTools.readOnly };
  // A tool only the row has keeps the shortcut the row shows, which knows a tablet and an unknown keyboard too.
  if (command.id.startsWith("bar:") && command.hint && !about && command.hint !== "›") return { line: command.hint };
  const id = command.id.replace(/^bar:/u, "");
  const keys = shortcutHint(ROW[id] ?? id, settings, mac);
  return { line: id === "sample:sentenceDown" ? keys?.replace("↑", "↓") : keys, about };
}
