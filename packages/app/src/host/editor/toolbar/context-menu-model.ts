// WEB-2131: the menu of a right click in the text (more2 in the prototype): what the pointer is on decides what it
// offers. Shift + right click stays the browser's menu (the shared ContextMenu already leaves it alone). A locked
// work has no menu at all. Actions the host cannot do yet are shown disabled ("nedostupno"), never hidden.
import type { MenuEntry } from "@ductura/ui";

import { COMMANDS, type CommandId } from "../../../../../../src/components/editor/commands/registry";

import { convertHr } from "../convert/messages.hr";
import { claimSourceHr } from "../claim-source/messages.hr";
import { leftHr } from "../left/messages.hr";
import { toolbarBehaviourHr as t } from "./messages.hr";

export type MenuRole = "student" | "teacher" | "collaborator";
export type MenuContext = {
  role: MenuRole; editable: boolean; hasSelection: boolean; canComment: boolean;
  /** ED-91: false greys out "U fusnotu" (no footnote can stand there) and "U blok-citat" (already a quote). */
  footnote?: boolean; inQuote?: boolean;
  /** A finger has no Ctrl+Shift+V, so the note about it is left out. */
  touch?: boolean;
  /** Which keyboard the keys are written for. */
  mac?: boolean;
};

const item = (id: string, label: string, hint?: string, disabled = false): MenuEntry => ({ kind: "item", id, label, hint, disabled });
/** NAR-8: an entry as the registry names it. */
const registered = (id: CommandId, c: MenuContext): MenuEntry => {
  const { name, keys, usable } = COMMANDS[id];
  return item(id, name, keys?.(c.mac === true), !usable({ editable: c.editable, selected: c.hasSelection, quote: c.inQuote === true, footnote: c.footnote !== false }));
};
const heading = (label: string): MenuEntry => ({ kind: "heading", label });

/** null: no menu (a locked work for a student). A collaborator may only read and comment, so only the comment item shows. */
export function textMenuEntries(c: MenuContext): MenuEntry[] | null {
  if (c.role === "student" && !c.editable) return null;
  if (c.role === "collaborator") {
    // INVENTAR §7 t. 5: a collaborator reads and comments, nothing else.
    return [heading(t.menuSelected), item("comment", t.menuCommentSelected, "Ctrl+Alt+M", !c.hasSelection || !c.canComment)];
  }
  const comment = item("comment", c.role === "teacher" ? t.menuSendComment : t.menuCommentSelected, "Ctrl+Alt+M", !c.hasSelection || !c.canComment);
  if (c.role === "teacher") {
    return [heading(t.menuReview), comment, item("note", "Privatna bilješka", undefined, !c.hasSelection), item("confirm", "Zatraži potvrdu", undefined, !c.hasSelection)];
  }
  // ED-POB-12: pasting stays the browser's own, so the work record still sees it as a paste.
  const plainPaste: MenuEntry[] = c.touch ? [] : [{ kind: "note", label: t.menuPlainPaste }];
  if (!c.hasSelection) return [heading(t.menuPlace), item("hole", t.quickHole), item("cite", t.quickCite, "@"), item("findSource", claimSourceHr.action), item("convert", convertHr.open), ...plainPaste];
  return [
    heading(t.menuSelected), comment, item("askMentor", leftHr.chapter.askMentor, undefined, !c.canComment), item("citeAfter", t.menuCiteAfter), item("findSource", claimSourceHr.action),
    heading(t.menuShape), item("bold", t.menuBold, "Ctrl+B"), item("italic", t.menuItalic, "Ctrl+I"),
    heading(t.menuMove), item("convert", convertHr.open), registered("toQuote", c), registered("toFootnote", c), registered("stash", c),
    registered("cut", c), item("copy", t.menuCopy, "Ctrl+C"),
    ...plainPaste,
  ];
}
