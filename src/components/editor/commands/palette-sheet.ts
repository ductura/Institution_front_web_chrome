/**
 * ED-POB-76: the tool's way to what until now stood only on the sheet. Each entry is listed only where it applies to what
 * is chosen, and runs the command the sheet already runs.
 */
import type { Editor } from "@tiptap/react";

import { citationAtCursor, removeCitationAtCursor } from "../../../../packages/app/src/host/editor/marks/cite-source";
import { captionHr } from "../../../../packages/app/src/host/editor/caption/messages.hr";
import { claimAt } from "../../../../packages/app/src/host/editor/claim-source/claim";
import { claimSourceHr } from "../../../../packages/app/src/host/editor/claim-source/messages.hr";
import { convertHr } from "../../../../packages/app/src/host/editor/convert/messages.hr";
import { imageHostHr } from "../../../../packages/app/src/host/editor/image/messages.hr";
import { followLink, linkActive, openHref } from "../../../../packages/app/src/host/editor/link/link-commands";
import { runBlockAction } from "../../../../packages/app/src/host/editor/selection-bubble/block-menu";
import { selectionBubbleHr as bubble } from "../../../../packages/app/src/host/editor/selection-bubble/messages.hr";
import { objectAtMenu, opensObject, removeObject } from "../../../../packages/app/src/host/editor/selection-bubble/object-at-menu";
import { requestSelectionAction } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { tableHr } from "../../../../packages/app/src/host/editor/table/messages.hr";
import { contextObject } from "../../../../packages/app/src/host/editor/toolbar/context-object";
import { toolbarBehaviourHr as context } from "../../../../packages/app/src/host/editor/toolbar/messages.hr";
import { requestToolbarAction, toolbarActionOffered } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { quoteToParagraph } from "../../../../packages/app/src/host/editor/toolbar/paragraph-tools";
import { dialogOffered, requestDialog } from "./dialog-request";
import { SHORTCUTS } from "./shortcut-definitions";

type Add = (id: string, label: string, run: () => void, hint?: string) => void;
/** A command's id, label, what runs and what stands beside it. */
export type SheetEntry = readonly [id: string, label: string, run: () => void, hint?: string];

const SAVE_COPY = SHORTCUTS.find(({ id }) => id === "manualCopy")!;

/** What applies now to a work that may be written in. */
export function sheetEntries(editor: Editor): SheetEntry[] {
  const list: SheetEntry[] = [];
  const add: Add = (id, label, run, hint) => { list.push([id, label, run, hint]); };

  if (claimAt(editor.state) !== null) add("findSource", claimSourceHr.action, () => { requestSelectionAction("findSource"); });
  if (editor.isActive("quote")) add("quoteBack", context.contextQuoteBack, () => { quoteToParagraph(editor); });
  if (citationAtCursor(editor.state) !== null) {
    if (dialogOffered("cite")) add("editCite", context.contextCiteOpen, () => { runBlockAction(editor, "editCite", null, null); });
    add("removeCite", context.contextCiteRemove, () => { removeCitationAtCursor(editor); });
  }
  const href = linkActive(editor) ? openHref(editor) : null;
  if (href !== null) add("openLink", bubble.actions.openLink, () => { followLink(href); });

  // A table counts from one of its cells too; a citation has its own two entries above.
  const block = contextObject(editor);
  const picked = block ?? objectAtMenu(editor, null, true);
  const object = picked && picked.node.type.name !== "citation" ? picked : null;
  if (object) {
    const name = bubble.object.accusative[object.node.type.name] ?? bubble.object.otherAccusative;
    const open = opensObject(editor, object);
    if (open) add("openObject", `${bubble.object.open} ${name}`, open);
    add("removeObject", `${bubble.object.remove} ${name}`, () => { removeObject(editor, object); });
  }
  if (block) add("caption", captionHr.open, () => { runBlockAction(editor, "caption", block.pos, null); });
  if (block?.kind === "image") {
    add("imagePlacement", imageHostHr.placement, () => { runBlockAction(editor, "placement", block.pos, null); });
    if (block.node.attrs.attachmentId) add("imageReplace", imageHostHr.replace, () => { runBlockAction(editor, "replace", block.pos, null); });
  }
  if (block?.kind === "table") {
    add("tableToText", convertHr.tableToText, () => { requestSelectionAction("tableToText"); });
    if (toolbarActionOffered("chartBar")) add("chartBar", tableHr.chartBar, () => { requestToolbarAction("chartBar"); });
    if (toolbarActionOffered("chartLine")) add("chartLine", tableHr.chartLine, () => { requestToolbarAction("chartLine"); });
    if (toolbarActionOffered("chartScatter")) add("chartScatter", tableHr.chartScatter, () => { requestToolbarAction("chartScatter"); });
    if (toolbarActionOffered("chartPie")) add("chartPie", tableHr.chartPie, () => { requestToolbarAction("chartPie"); });
  }
  if (toolbarActionOffered("variantKeep")) add("variantKeep", context.contextVariantKeep, () => { requestToolbarAction("variantKeep"); });
  if (toolbarActionOffered("variantAsk")) add("variantAsk", context.contextVariantAsk, () => { requestToolbarAction("variantAsk"); });
  if (toolbarActionOffered("manualCopy")) add("saveCopy", SAVE_COPY.label, () => { requestToolbarAction("manualCopy"); }, SAVE_COPY.keys);
  return list;
}
