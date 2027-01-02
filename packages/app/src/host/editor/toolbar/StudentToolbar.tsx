"use client";

// PIL-K-TRAKA (WEB-1601/2131): the student's editor draws EditorToolbarHost in the tools slot, in place of
// the copied EditorToolbar. Every tool runs the very command the copied toolbar ran (TOOLS, BLOCK_STYLES of
// EditorToolbarFor, same checks at the click), so a change reaches the journal as before. What the new bar has
// no button for (Umetni, Pretvori, Posebni znak, Prikaz, Izvezi and their dialogs) stays here as menus over
// the same helpers and the same words; nothing is new in look or in text.
// ED-30 (P2-1a): the bar now has its behaviour: "Više", folding by width and the tool tips (ToolbarBehaviour.tsx).
// ED-31 (P2-1b): the context button knows where the cursor is, Prikaz has the text size on the screen, and a
// phone gets "Brzi alati" above the keyboard. Only actions this editor has are offered; the rest stay hidden.
import "./text-size.css";
import "./text-look.css";

import { lazy, startTransition, Suspense, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, ContextMenu, Dialog, type MenuEntry, type MenuPoint, type ShellTheme } from "@ductura/ui";
import type { Editor } from "@tiptap/core";

import { BLOCK_STYLES, blockStyleOf, stateOf, TOOLS, type ToolbarState as EditorState } from "@/components/editor/EditorToolbarFor";
import { useEscLayer } from "@/components/editor/esc-layers";
import { useLocalEditorIfAny, useLocalIsolatedEditIfAny } from "@/components/editor/LocalDocument";
import { ReadingSlot, TopBarCenterSlot } from "@/components/editor/WorkspaceTopBar";
import { MarkerPalette } from "@/components/editor/addons/MarkerPalette";
import { addonsMessages } from "@/components/editor/addons/messages.hr";
import { useDictation } from "@/components/editor/addons/dictation/useDictation";
import type { EditorHelpView } from "@/components/editor/help/EditorHelp";
import { requestEditorGuide } from "@/components/editor/help/EditorHelpMenu";
import { ORDERED_ITEM } from "../../../../../editor-core/src/lists/ordered-item";
import { splitHr } from "../split/messages.hr";
import { useOpenFind } from "@/components/editor/commands/open-find";
import { editorCommandsHr } from "@/components/editor/commands/messages.hr";
import { registerEditorToolbarActions } from "@/components/editor/commands/palette";
import { offerToolForms } from "@/components/editor/commands/tool-forms";
import { offerToolRules } from "@/components/editor/commands/tool-rules";
import { sampleAHr } from "@/components/editor/commands/sample-a.messages.hr";
import { PARAGRAPH_ALIGNMENTS } from "../../../../../editor-core/src/document/document/schema";
import { isEditorV5 } from "../../../../../editor-core/src/editor/extensions-v5";
import { alignmentOf, alignSelection } from "../ogl-naredbe-a/ParagraphLayout";
import { crossReferenceMessages } from "@/components/editor/crossref/messages.hr";
import { useV3EditorDialogs, type FootnoteDialogComponent } from "@/components/editor/footnotes/useV3EditorDialogs";
import { EditorCitationSettings } from "@/components/editor/parts/EditorCitationSettings";
import { EditorWorkParts } from "@/components/editor/parts/EditorWorkParts";
import { workPartsMessages } from "@/components/editor/parts/messages.hr";
import type { ContextualWorkPart } from "@/components/editor/parts/WorkPartsDialog";
import { useWorkPartLinks } from "@/components/editor/parts/useWorkPartLinks";
import { setSplitOpen, useSplitOpen } from "@/components/editor/split/split-open";
import { setSheetTheme, useSheetTheme } from "@/components/shell/useSheetTheme";
import {
  glyphOf, insertChar, insertHole, pushRecent, readRecent, SPECIAL_CHARS, writeRecent,
} from "@/components/editor/toolbar-menu";
import { askPrintPreview, askWordDownload } from "@/components/editor/print-export/print-event";
import { oglAlatiHr } from "../ogl-alati/messages.hr";
import { insertSourceAction } from "../sources-mention/new-source-request";
import { exportText } from "@/components/editor/EarlierDraft";
import { workText } from "@/components/editor/work-text";
import { messagesHr as t } from "@/lib/i18n/messages.hr";

import { useStudentToast } from "../../student/toast/StudentToasts";
import { formulaToolsOf, useAssignmentTools, useFormulaHost } from "../formula/FormulaHost";
import { formulaHostHr } from "../formula/messages.hr";
import { mentorActionHr } from "../../../../../../src/components/editor/experience/work-experience.ts";
import { useCodeBlockHost } from "../code-block/CodeBlockHost";
import { useMarkerClick } from "../marker-click/MarkerClickHost";
import { RICH_BLOCK_IDS, useRichBlocks } from "../rich-blocks/RichBlocksHost";
import { codeBlockHr } from "../code-block/messages.hr";
import { QuickTableGrid, quickTableOrigin, type TableOrigin } from "../table/QuickTableGrid";
import { useTableHost } from "../table/TableHost";
import { CaptionHost } from "../caption/CaptionHost";
import { tableHr } from "../table/messages.hr";
import { useImageHost } from "../image/ImageHost";
import { useInsertBlocks } from "../insert-blocks/InsertBlocksHost";
import { mohrMenuLabel } from "../mohr/messages.hr";
import { toolNotLoaded, useLazyTool } from "./lazy-tool";
import { insertBlocksHr } from "../insert-blocks/messages.hr";
import { QuoteLengthNote } from "../quote/QuoteLengthNote";
import { insertReviewHeader } from "../quote/quote-blocks";
import { quoteBlocksHr } from "../quote/quote-blocks.messages.hr";
import { GENERAL_PROFILE, serverProfile, type RuleProfile } from "../rules/profiles";
import { SkeletonDialog } from "../areas/skeleton/SkeletonDialog";
import { SectionPreview } from "../paged/SectionPreview";
import { PageFormatDialog } from "@/components/editor/pages/PageFormatDialog";
import { pagesMessages } from "@/components/editor/pages/messages.hr";
import { requestPageJump } from "../status/PageJump";
import { useWorkPageFormat } from "../page-format/use-work-page-format";
import { DEFAULT_PAGE_VIEW, keepPageView, readPageView, watchPageView, type PageView } from "../paged/paged";
import { commitFixWithPoint } from "../fix-checkpoint/fix-checkpoint";
import { PagedSheet } from "../paged/PagedSheet";
const TwoPages = lazy(() => import("../paged/TwoPages").then((m) => ({ default: m.TwoPages })));
import { useLastEdit } from "../writing-view/last-edit";
import { useWritingView } from "../writing-view/use-writing-view";
import { pagedHr } from "../paged/messages.hr";
import { useSkeletonAvailability } from "../areas/skeleton/use-skeleton-availability";
import { skeletonMessages } from "../areas/skeleton/messages.hr";
import { NewWorkSkeletonDialog } from "../skeleton/NewWorkSkeletonDialog";
import { newWorkSkeletonAvailability } from "../skeleton/new-work-skeleton";
import { MissingStructureDialog, missingStructureHr } from "../skeleton/MissingStructureDialog";
import { FillHoleDialog, fillHoleHr } from "../marks/FillHoleDialog";
import { fillHole, hasHoleToFill } from "../marks/hole-fill";
import { newWorkSkeletonMessages } from "../skeleton/messages.hr";
import { createApi } from "../../../../../../src/client/api.ts";
import { readAttachment } from "../../../../../../src/client/work-attachments.ts";
import { assignmentIdFromPath, downloadLatexPackage, latexMenuItem, useLatexStyle } from "../stem/latex-export-menu";
import { stemHr } from "../stem/messages.hr";
import { readingOf, useEditorReading } from "../read-aloud/ReadAloudHost";
import { readAloudHr } from "../read-aloud/messages.hr";
import { readingSettingsHr } from "../reading-settings/messages.hr";
import { ReadingSettingsDialog } from "../reading-settings/ReadingSettingsDialog";
import { moveChapterInEditor, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";
import { BLOCK_ACTIONS, isBlockAction, requestSelectionAction } from "../selection-bubble/selection-action-event";
import { placeFromFlags, type ContextAction, type CursorPlace } from "./context-button";
import { contextObject, runObjectAction } from "./context-object";
import { useOfferSlashCommands } from "../slash-commands";
import { EditorToolbarHost } from "./EditorToolbarHost";
import { toolbarBehaviourHr } from "./messages.hr";
import { withOffReasons, type OffContext } from "./off-reasons";
import { requestShortcutList } from "../../../../../../src/components/editor/commands/shortcut-definitions.ts";
import { dialogsBHr } from "../dialogs-b/messages.hr";
import { requestWorkHistory, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { requestSubmitDialog } from "../../../../../../src/components/editor/commands/submit-dialog-event";
import { goToStudentPage } from "../../../../../../src/components/editor/commands/palette-sample-a";
import { selectionToFootnoteHr } from "../footnote/selection-to-footnote";
import { moveSentenceFromMenu, sentenceMenuHr } from "../sentence/sentence-menu";
import { insertPhrase } from "../phrases/phrases";
import { PhrasesDialog } from "../phrases/PhrasesDialog";
import { EditorAddonsDialog } from "../editor-addons/EditorAddonsDialog";
import { editorAddonsHr } from "../editor-addons/messages.hr";
import { keepAddonChoice } from "../editor-addons/editor-addons";
import { useEditorAddons } from "../editor-addons/useEditorAddons";
import { CLEAN_TOGGLE_EVENT, listenCleanKey } from "./clean-key";
import { useToolbarActionRequest } from "./palette-request";
import { useSampleCAnswers } from "./sample-c-answers";
import { listenCommentKey } from "./comment-key";
import { listenHeadingKey } from "./heading-key";
import { listenLinkKey } from "./link-key";
import { listenPageBreakKey } from "./page-break-key";
import { applyLink, linkActive, linkAvailable, linkTextOf, listLinks, removeLink, removeLinkAt } from "../link/link-commands";
import { UnlinkDialog } from "../link/UnlinkDialog";
import { LinkDialog } from "../link/LinkDialog";
import { linkHr } from "../link/messages.hr";
import { canStep, DEFAULT_ZOOM, saveZoom, snapZoom, stepZoom, subscribeZoom, zoomNow, zoomPercent, zoomToast } from "./text-size";
import { ToolbarMenuLayer } from "./ToolbarBehaviour";
import { InsertPalette } from "./InsertPalette";
import oglStyles from "../shell/ogl-dialog.module.css";
import { hasUnderline, listenUnderlineKey, toggleUnderline } from "./underline-tool";
import { lastTextColor, setTextColor, textLookCan, textLookOffered } from "./text-look";
import { TextLookDialog, type TextLook } from "./TextLookDialog";
import { useCarryLook } from "./use-carry-look";
import { cleanOffered, clearFormatting, formatMarkOffered, formatSnapshot, toggleFormatMark } from "./format-marks";
import { ToolbarBookmarks } from "./ToolbarBookmarks";
import { citationAtCursor, removeCitationAtCursor } from "../marks/cite-source";
import { anchorBox } from "./toolbar-fit";
import { ToolbarCounters } from "./ToolbarCounters";
import type { BlockStyle, ToolbarCommands, ToolbarState } from "./toolbar-model";
import { DEFAULT_PREFS, loadPrefs, savePrefs, type ToolbarPrefs } from "./toolbar-prefs";
import { leftHr } from "../left/messages.hr";
import { dialogOffered, requestDialog, useDialogOffered, useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request";
import { requestImportText } from "../import-text/import-text-request";
import { importHostHr } from "../import/messages.hr";
import { marksHr } from "../marks/messages.hr";
import { keepGutter, readGutter, watchGutter } from "../marks/gutter-pref";
import { showGutter } from "../marks/marks-model";
import { keepPageEstimate, readPageEstimate, watchPageEstimate } from "../marks/page-estimate";
import { currentShell, readClean, setClean, setShell, sheetItems, shellItems, spellingItems, typoItem, viewItems } from "./view-menu";
import { goToNext, menuState, toggleSpelling } from "@/components/editor/spelling";
import { editorSpellingHr } from "@/components/editor/spelling/messages.hr";
import { activeSpelling, spellingVersion, subscribeSpelling } from "../spelling/active-spelling";
import { setTypingTypography, subscribeTypingTypography, typingTypographyOn } from "../../../../../editor-core/src/typography/typing-switch.ts";
import { DraftPanelHost } from "../draft-panel/DraftPanelHost";
import { toggleFocusMode } from "@/components/editor/layout-prefs/focus-mode";
import { FocusToolButton } from "./FocusToolButton";
import { READING_OMIT, ReadingTools } from "./ReadingTools";
import { requestStructureRail } from "@/components/editor/layout-prefs/structure-rail";
import { requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { askComment } from "../comments/ask-comment";
import { readSheetToc, setSheetToc, sheetTocKeyOf, subscribeSheetToc } from "../toc/sheet-toc";
import { ExportTocDialog } from "../toc/ExportTocDialog";
import { requestTocExport } from "../toc/toc-export-request";
import { requestPregledView } from "../right/pregled-view";
import { useSelectionActions } from "../selection-bubble/selection-actions";
import { blockInUse, objectInUse, selectionInUse, writesOverHidden } from "../text-focus";
import { requestSelfNote } from "../status/SelfNoteStatus";
import { statusHostHr } from "../status/messages.hr";
import { countTextWords } from "@/lib/i18n/length-line";
import { pluralHr } from "@/lib/i18n/hr";
import { pregledHr } from "../right/messages.hr";
import { addParagraphVariant, currentParagraph, keepParagraphVariant, quoteToParagraph } from "./paragraph-tools";
import { hideInlineChanges, inlineChangesShown, showInlineChanges } from "./submitted-changes-inline";
import { goToNextSubmittedChange, jumpToChangedBlock, readSubmittedChanges, type SubmittedChanges } from "./next-submitted-change";
import { undoSentence } from "../undo-name/messages.hr";
import { trackUndoSteps, undoNameOf } from "../undo-name/undo-steps";
import { smithMenuLabel } from "../smith/messages.hr";
import { SubmittedChangesDialog } from "./SubmittedChangesDialog";
import { lazyDialog } from "../../lazy-part";

// Loaded apart from the editor: drawn only once it is opened.
const LektaDialog = lazyDialog(() => import("../lekta/LektaDialog").then((m) => m.LektaDialog), true);
const RunningDialog = lazyDialog(() => import("../paged/RunningDialog").then((m) => m.RunningDialog));

/** The browser's storage, reached lazily: even reaching it can throw. */
const localStore = () => window.localStorage;

/** "Stavi tekst rada u međuspremnik": the whole work as plain text (work-text.ts). False when refused. */
async function copyWorkText(editor: Editor | null): Promise<boolean> {
  if (!editor || editor.isDestroyed) return false;
  try {
    await globalThis.navigator.clipboard.writeText(workText(editor.state.doc));
    return true;
  } catch {
    return false;
  }
}

/** What the toast says after "Stavi tekst rada u međuspremnik" (prototype ACT.copy). */
export const copyToastText = (ok: boolean): string => ok ? toolbarBehaviourHr.copyDone : toolbarBehaviourHr.copyFailed;

/** Read the current draft locally, including unsubmitted edits and the text of tables and footnotes. */
function downloadWorkText(editor: Editor | null): boolean {
  if (!editor || editor.isDestroyed) return false;
  try {
    exportText(workText(editor.state.doc), "rad.txt");
    return true;
  } catch {
    return false;
  }
}

export function exportMenuItems(editor: Editor | null): { id: string; label: string; disabled?: boolean; hint?: string }[] {
  return [
    { id: "docx", label: t.toolbar.exportItems.docx, hint: toolbarBehaviourHr.exportDocxHint },
    { id: "print", label: t.toolbar.exportItems.print, hint: toolbarBehaviourHr.exportPrintHint },
    { id: "copy", label: toolbarBehaviourHr.exportCopy, disabled: !editor || editor.isDestroyed },
    { id: "txt", label: toolbarBehaviourHr.exportTxt, disabled: !editor || editor.isDestroyed },
  ];
}

/** NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" after the file exports; off until the work's document is known. */
export function evidenceMenuItem(documentId: string | undefined): { id: "evidence"; label: string; hint: string; disabled: boolean } {
  return { id: "evidence", label: toolbarBehaviourHr.exportEvidence, hint: toolbarBehaviourHr.exportEvidenceHint, disabled: !documentId };
}

const live = (editor: Editor | null): editor is Editor => !!editor && !editor.isDestroyed && editor.isEditable;

/** The font the student sees on the sheet: the faculty's, the manuscript's or the reading font, whichever is in force. */
const fontOfSheet = (editor: Editor): string | undefined =>
  editor.isDestroyed ? undefined : getComputedStyle(editor.view.dom.querySelector("p") ?? editor.view.dom).fontFamily || undefined;

/**
 * F4-EDI-R01: whether this editor's schema holds the numbered list item (contract v4 §2.2). Only the v4
 * extensions have it; under v1 and v3 the bar does not offer "Numerirani popis" at all.
 */
export function hasNumberedList(editor: Editor | null): boolean {
  return !!editor && !editor.isDestroyed && !!editor.schema.nodes[ORDERED_ITEM];
}

/** Whether the selection is in a numbered list item; false where the schema has none. */
export function inNumberedList(editor: Editor | null): boolean {
  return hasNumberedList(editor) && editor!.isActive(ORDERED_ITEM);
}

/** The editor's state as the toolbar model wants it; the numbered list is on only in a v4 item (`inNumberedList`). */
export function toolbarStateOf(s: EditorState, numbered = false): ToolbarState {
  return {
    canUndo: s.canUndo, canRedo: s.canRedo, block: blockStyleOf(s), bold: s.bold, italic: s.italic,
    bulletList: s.bulletItem, numberedList: numbered, quote: s.quote, editable: s.editable,
  };
}

/** The bar's tools left out for this editor: the numbered list where the schema has no item for it. */
export function omittedTools(editor: Editor | null): "numberedList"[] {
  return hasNumberedList(editor) ? [] : ["numberedList"];
}

/** The names the copied toolbar gave its tools, kept (the @ductura/ui bar names the headings and the quote differently). */
/** The copied toolbar's accessible name, kept for the bar (WEB-15 finds the bar by it). */
export const KEPT_TOOLBAR_LABEL = t.toolbar.label;

export const KEPT_LABELS = {
  paragraph: t.toolbar.paragraph, heading1: t.toolbar.heading1, heading2: t.toolbar.heading2, heading3: t.toolbar.heading3, quote: t.toolbar.quote,
} as const;

/** The toolbar's commands over one editor: the copied toolbar's own, checked again at the click. */
export function toolbarCommands(editor: Editor | null): ToolbarCommands {
  const tool = (key: string) => () => {
    const found = TOOLS.find((candidate) => candidate.key === key);
    if (!found || !live(editor) || !(found.enabled?.(stateOf(editor)) ?? true)) return;
    found.run(editor);
  };
  return {
    undo: tool("undo"), redo: tool("redo"), toggleBold: tool("bold"), toggleItalic: tool("italic"),
    toggleBulletList: tool("bulletItem"), toggleQuote: tool("quote"),
    // As Mod-Shift-7 does (ordered-item.ts): the block becomes an item and back; nothing without the v4 item.
    toggleNumberedList: () => { if (live(editor) && hasNumberedList(editor)) editor.chain().focus().toggleNode(ORDERED_ITEM, "paragraph").run(); },
    setBlock: (style: BlockStyle) => { if (live(editor)) BLOCK_STYLES.find((b) => b.key === style)?.run(editor); },
  };
}

/**
 * ED-31: where the cursor is, for the context button. The block styles are the design's levels: heading 1 the
 * work's title (no button), 2 the chapter, 3 the subchapter. List and quote are flat paragraphs here (E1).
 */
export function cursorPlaceOf(s: EditorState): CursorPlace {
  const headingLevel = s.heading1 ? 1 : s.heading2 ? 2 : s.heading3 ? 3 : undefined;
  return placeFromFlags({ headingLevel, quote: s.quote, list: s.bulletItem });
}

/** Cross-reference support is determined by the open work's schema. */
export function hiddenContextActions(canCrossReference: boolean): ContextAction[] {
  return canCrossReference ? [] : ["heading.xref"];
}

/** The entries of Umetni that put something in place of the marked text (palette-hidden.ts has the same for "Svi alati"). */
const WRITES_OVER: ReadonlySet<string> = new Set(["footnote", "xref", "table", "image", "formula", "inlineFormula", "chem", "codeBlock", "hole", "phrase", "characters"]);

/** Runs a context action over the editor; the cross-reference dialog comes from the shell. */
export function runContextAction(editor: Editor | null, id: ContextAction, openCrossReference?: () => void): void {
  if (!live(editor)) return;
  const commands = toolbarCommands(editor);
  if (id === "heading.level2") commands.setBlock("heading2");
  else if (id === "heading.level3") commands.setBlock("heading3");
  else if (id === "heading.up" || id === "heading.down") moveChapterInEditor(editor, id === "heading.up" ? "up" : "down");
  else if (id === "heading.xref") openCrossReference?.();
  else if (id === "quote.back") quoteToParagraph(editor);
  else if (id === "quote.cite") insertSourceAction(editor, "cite");
  else if (id === "list.leave") commands.toggleBulletList();
}


/** Manji / Veći tekst in Prikaz: off at the ends of the five steps; Veći shows the size now. */
export function textSizeItems(zoom: number): { id: "textSmaller" | "textLarger"; label: string; disabled: boolean }[] {
  return [
    { id: "textSmaller", label: toolbarBehaviourHr.textSmaller, disabled: !canStep(zoom, -1) },
    { id: "textLarger", label: `${toolbarBehaviourHr.textLarger} (${zoomPercent(zoom)} %)`, disabled: !canStep(zoom, 1) },
  ];
}

/** Puts the size on <html>: the sheet's type is multiplied by --tz (reading-font.css); 100 % leaves no trace. */
export function applyZoom(zoom: number, root: HTMLElement = document.documentElement): void {
  const z = snapZoom(zoom);
  if (z === DEFAULT_ZOOM) { root.removeAttribute("data-text-size"); root.style.removeProperty("--tz"); return; }
  root.setAttribute("data-text-size", String(zoomPercent(z)));
  root.style.setProperty("--tz", String(z));
}

type Item = { id: string; label: string; disabled?: boolean; /** The reason an item is off, shown beside it. */ hint?: string };
type MenuRow = Item | Extract<MenuEntry, { kind: "heading" | "separator" | "note" }>;

/** ED-CIJELI (features.js "Uvoz postojećeg teksta"): the prototype's name of the import dialog. */
const importTextLabel = "Uvoz postojećeg teksta";

/** ED-44 (P2-16): the prototype's "Umetni" items the host cannot insert yet; shown, never hidden (Val 6). */
export const PENDING_INSERTS = ["phrase", "variant"] as const;
/** The prototype's "Umetni" (toolbar2.js menu-ins), in order; every other item of the host follows after a separator. */
const INSERT_ORDER = ["chapter", "cite", "newSource", "table", "image", "footnote", "xref", "hole", "phrase", "variant", "characters"];
/** The prototype's words beside the items. A reason an item is off (`hint` already set) wins over these. */
const INSERT_HINTS: Record<string, string> = {
  cite: "@", newSource: "dodaj i odmah citiraj", table: "s brojem i izvorom", image: "s brojem, naslovom i izvorom",
  footnote: "objašnjenje na dnu", xref: "poglavlje, tablica, slika", hole: "oznaka [?], vratite se poslije",
  phrase: "/fraza", variant: "dodaj još jednu", characters: "„ ” … ° ×",
};

/**
 * The host's insert items with the prototype's pending ones put in their place, disabled and marked "nedostupno":
 * the prototype's items first in its order and with its hints, then a separator, then the app's own items.
 */
export function withPendingInserts(items: readonly Item[]): MenuRow[] {
  const pending = PENDING_INSERTS.map((id): Item => ({
    id, label: t.toolbar.insertItems[id], disabled: true, hint: toolbarBehaviourHr.menuUnavailable,
  }));
  const all = [...items, ...pending.filter((p) => !items.some((i) => i.id === p.id))]
    .map((item): Item => ({ ...item, hint: item.hint ?? INSERT_HINTS[item.id] }));
  const rank = (id: string) => { const at = INSERT_ORDER.indexOf(id); return at < 0 ? INSERT_ORDER.length : at; };
  const sorted = all.map((item, at) => ({ item, at })).sort((a, b) => rank(a.item.id) - rank(b.item.id) || a.at - b.at).map((x) => x.item);
  const known = sorted.filter((i) => INSERT_ORDER.includes(i.id));
  const extras = sorted.filter((i) => !INSERT_ORDER.includes(i.id));
  return extras.length ? [...known, { kind: "separator" }, ...extras] : known;
}

/** ED-PROTOTIP-USKLADI: `tool` names the prototype's icon (prototype-look.css); the words stay the button's name. */
function Menu({ label, tool, items, onSelect, onOpen }: {
  label: string; tool: string; items: readonly MenuRow[]; onSelect: (id: string) => void;
  /** ED-OGL-4: the tool opens a dialog (the sample's Umetni palette) instead of a menu. */
  onOpen?: () => void;
}) {
  const [anchor, setAnchor] = useState<MenuPoint | null>(null);
  const layer = useContext(ToolbarMenuLayer);
  const entries: MenuEntry[] = items.map((item) => "kind" in item ? item : { kind: "item", ...item });
  const close = () => setAnchor(null);
  useEscLayer(anchor !== null, close);
  const menu = <ContextMenu anchor={anchor} entries={entries} label={label} followAnchor={Boolean(layer)} onClose={close} onSelect={onSelect} />;
  return (
    <>
      <Button tone="quiet" aria-haspopup={onOpen ? "dialog" : "menu"} aria-expanded={onOpen ? undefined : anchor !== null} aria-label={onOpen ? label : `${label} ▾`} data-tool={tool} title={label}
        // The button takes the focus (Safari leaves it on the text): the menu hands it back there, and a scroll of
        // the sheet, which does not hold the button, leaves the menu open.
        // When the menu flips left, its opening animation still needs to overlap Više.
        onClick={(e) => {
          const b = anchorBox(e.currentTarget);
          const folded = e.currentTarget.hasAttribute("data-folded");
          e.currentTarget.focus({ preventScroll: true });
          if (onOpen) { onOpen(); return; }
          setAnchor({ x: folded ? b.left + b.width / 2 : b.left, y: b.bottom });
        }}>{label}{onOpen || tool === "align" ? null : <span data-menu-caret="" aria-hidden="true"> ▾</span>}</Button>
      {layer ? createPortal(menu, layer) : menu}
    </>
  );
}

const alignHr = sampleAHr.style.layout;
const TYPING_EVENTS = new Set(["beforeinput", "input", "keydown", "keypress", "textInput", "compositionend"]);

/** The editor's state, read again on every transaction and kept when nothing changed (the host has no @tiptap/react). */
function useEditorSnapshot(editor: Editor | null, version?: number) {
  const snapshot = () => ({
    ...stateOf(editor),
    ...formatSnapshot(editor, version),
    numbered: inNumberedList(editor),
    underline: !!editor && !editor.isDestroyed && !!editor.schema.marks?.underline && editor.isActive("underline"),
    marker: editor && !editor.isDestroyed ? (editor.getAttributes("highlight").color as string | undefined) : undefined,
    underlineStyle: textLookOffered(editor, "underlineStyle", version) && editor.isActive("underlineStyle"),
    textColor: textLookOffered(editor, "textColor", version) && editor.isActive("textColor"),
    textLookOff: {
      underlineStyle: !textLookOffered(editor, "underlineStyle", version) || !textLookCan(editor, "underlineStyle"),
      textColor: !textLookOffered(editor, "textColor", version) || !textLookCan(editor, "textColor"),
    },
    undoName: undoNameOf(editor),
    selectionEmpty: !editor || editor.isDestroyed || editor.state.selection.empty,
    variantGroup: currentParagraph(editor)?.node.attrs.variantGroup as string | null | undefined,
    alignment: live(editor) && editor.isEditable ? alignmentOf(editor) : null,
    citation: live(editor) && editor.isEditable ? citationAtCursor(editor.state) : null,
    object: live(editor) ? contextObject(editor)?.kind : undefined,
  });
  const [state, setState] = useState(snapshot);
  useEffect(() => {
    // Before the listener below, so the names are ready when it reads them.
    if (editor && !editor.isDestroyed) trackUndoSteps(editor);
    // A transition (Daniel 7. 12.: at most 20 ms a letter): the read runs inside the browser's input event,
    // where React would draw the toolbar before the letter.
    const read = () => {
      const next = snapshot();
      startTransition(() => setState((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next)));
    };
    read();
    if (!editor || editor.isDestroyed) return;
    // While typing, the toolbar is read in the frame after the letter, once a frame (PERF-11): out of the key's task.
    let frame: number | null = null;
    const onTransaction = () => {
      const event = typeof window === "undefined" ? undefined : window.event;
      if (event && TYPING_EVENTS.has(event.type) && typeof requestAnimationFrame === "function") {
        if (frame === null) frame = requestAnimationFrame(() => { frame = null; if (!editor.isDestroyed) read(); });
        return;
      }
      read();
    };
    editor.on("transaction", onTransaction);
    // NAR-1: entering a table's cell moves no selection; the context button still has to follow.
    const dom = editor.view.dom;
    const later = () => { requestAnimationFrame(() => { if (!editor.isDestroyed) read(); }); };
    dom.addEventListener("focusin", later);
    return () => { dom.removeEventListener("focusin", later); editor.off("transaction", onTransaction); if (frame !== null) cancelAnimationFrame(frame); };
  }, [editor, version]);
  return state;
}

/** Menu entries that need an assignment's work: its mentor, its history, its submission or the help about them. */
const ASSIGNMENT_ONLY: ReadonlySet<string> = new Set(["viewMentor", "viewPrint", "viewHistory", "viewDiff", "viewInlineDiff", "recorded-help", "writing-help", "first-sentence-help",
  "history", "self-note", "next-change", "prev-change", "ask-variant"]);

/** The student's toolbar, bound to the local document. */
export function StudentToolbar({ workPartsKey, assignmentId, documentId, footnoteDialog, confirmedWorkSchemaVersion, underlineAvailable, skeletonProfile, trailingTools, openHelp, openCommands, openStyle, personal = false }: {
  workPartsKey: string; assignmentId?: string; documentId?: string; footnoteDialog?: FootnoteDialogComponent; confirmedWorkSchemaVersion?: number;
  underlineAvailable?: boolean;
  /** Profile whose sections the "Kostur rada" dialog offers; the general academic work when absent. */
  skeletonProfile?: RuleProfile | null;
  trailingTools?: ReactNode;
  openHelp?: (view: EditorHelpView) => void;
  openCommands?: () => void;
  /** ED-OGL-12: opens "Stil odlomka" where its dialog is mounted; the style control is then the sample's button. */
  openStyle?: () => void;
  /** A text of one's own on this device (a skica): no mentor, no submission, no history and no sources kept on the server. */
  personal?: boolean;
}) {
  // The framed workspace owns the compact toolbar, including Više and Fokus.
  const inBar = useContext(TopBarCenterSlot) !== null;
  const readingMode = useContext(ReadingSlot);
  // ED-OGL-1: a work not started yet has the same bar without a document (no provider, so no editor: every tool that needs one is off).
  const editor = useLocalEditorIfAny();
  const isolated = useLocalIsolatedEditIfAny();
  const commitLektaFix = useMemo(() => !personal && assignmentId && documentId && isolated
    ? commitFixWithPoint(editor, documentId, isolated) : undefined, [personal, assignmentId, documentId, isolated, editor]);
  const state = useEditorSnapshot(editor, confirmedWorkSchemaVersion);
  const theme = useSheetTheme();
  const splitOpen = useSplitOpen();
  // The host title is separate from the manuscript; its outline includes first-level chapters.
  const v3 = useV3EditorDialogs(editor, confirmedWorkSchemaVersion, footnoteDialog, true);
  // The general academic work until the caller names a profile; the student's choice of rules is the server's (FAK-3).
  // The sheet's own read of the server's rules, which the dialogs and tools below read too.
  const { format: pageFormat, read: formatRules } = useWorkPageFormat(assignmentId, skeletonProfile);
  const serverRules = formatRules?.kind === "ready" ? formatRules.rules : null;
  const workProfile = useMemo(() => skeletonProfile ?? (serverRules ? serverProfile(serverRules) : GENERAL_PROFILE), [skeletonProfile, serverRules]);
  const assignmentTools = useAssignmentTools(assignmentId);
  const workTools = formulaToolsOf(workProfile, assignmentTools);
  // "Dodaci editora": the student's own switches; they only gate the Umetni items.
  const addons = useEditorAddons(assignmentId ?? documentId ?? workPartsKey, workTools);
  const formula = useFormulaHost(editor, confirmedWorkSchemaVersion, workTools);
  const richBlocks = useRichBlocks(editor, confirmedWorkSchemaVersion);
  // ED-84: Tablica, v4 radovi samo.
  const table = useTableHost(editor, confirmedWorkSchemaVersion);
  // F4-PM2-R05: Slika, v4 radovi samo; the work is the one in the address.
  const image = useImageHost(editor, confirmedWorkSchemaVersion, typeof window === "undefined" ? null : assignmentIdFromPath(window.location.pathname));
  const skeletonState = useSkeletonAvailability(editor, workProfile);
  const newSkeletonState = newWorkSkeletonAvailability(editor);
  const latexStyle = useLatexStyle(typeof window === "undefined" ? null : assignmentIdFromPath(window.location.pathname));
  const [dialog, setDialog] = useState<"parts" | "citation" | "reading" | "skeleton" | "newSkeleton" | "missingStructure" | "fillHole" | "structure" | "pageFormat" | "running" | "lekta" | "phrases" | "characters" | "diff" | "addons" | "evidence" | null>(null);
  const [submittedChanges, setSubmittedChanges] = useState<SubmittedChanges | null>(null);
  useEffect(() => {
    if (dialog !== "diff" || !editor || !documentId) return;
    let active = true;
    setSubmittedChanges(null);
    void readSubmittedChanges(editor, documentId).then((changes) => { if (active) setSubmittedChanges(changes); });
    return () => { active = false; };
  }, [dialog, editor, documentId]);
  const [markerOpen, setMarkerOpen] = useState(false);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [textLook, setTextLook] = useState<TextLook | null>(null);
  const markerSupported = Boolean(editor && !editor.isDestroyed && editor.schema.marks.highlight);
  const applyMarker = (color: string | null) => {
    setMarkerOpen(false);
    if (!live(editor) || !editor.schema.marks.highlight) return;
    const chain = editor.chain().focus();
    if (color) chain.setMark("highlight", { color }).run();
    else chain.unsetMark("highlight", { extendEmptyMarkRange: true }).run();
  };
  const [partTarget, setPartTarget] = useState<ContextualWorkPart | null>(null);
  const openWorkParts = useCallback((part: ContextualWorkPart | null) => {
    setPartTarget(part);
    setDialog("parts");
  }, []);
  // ED-127: the selection the link goes on, kept while its dialog has the focus.
  const [linkAt, setLinkAt] = useState<{ doc: Editor["state"]["doc"]; from: number; to: number; href: string; text: string; onLink: boolean } | null>(null);
  const [recent, setRecent] = useState<string[]>(() => readRecent());
  // ED-133: "List podijeljen na stranice", in the faculty's page format.
  // FAK-21: pages with the title page are the default and what pages come back to.
  const [pageView, setPageView] = useState<PageView>("paper");
  useEffect(() => { setPageView(readPageView()); return watchPageView(setPageView); }, []);
  const paged = pageView !== "continuous";
  const writingView = useWritingView(editor, paged);
  const [twoPages, setTwoPages] = useState(false);
  const togglePages = () => { keepPageView(paged ? "continuous" : DEFAULT_PAGE_VIEW); toast(paged ? pagedHr.off : pagedHr.printOn); };
  const toggleA4 = () => { keepPageView(pageView === "a4" ? "paper" : "a4"); toast(pageView === "a4" ? pagedHr.on : pagedHr.printOn); };
  // "Procjena stranica u rubu" is an item of Prikaz in the prototype (toolbar2.js 124), not a menu of its own.
  useDialogRequest("lekta", () => setDialog("lekta"), !!editor && !!assignmentId && !readingMode?.active);
  useDialogRequest("pageFormat", () => setDialog("pageFormat"));
  useDialogRequest("evidence", () => setDialog("evidence"), !!documentId);
  // The pictures of the work are read through the shared client; a work with pictures is saved as rad.zip.
  const saveLatex = () => {
    void downloadLatexPackage(editor, confirmedWorkSchemaVersion, latexStyle, (attachmentId) => readAttachment(createApi(), attachmentId))
      .then((done) => toast(!done.ok ? done.reason : done.images > 0 ? stemHr.latex.donePackage(done.images) : stemHr.latex.done), () => toast(stemHr.latex.failed));
  };
  // From the export window the row is always there; a work that cannot be made into LaTeX gets the reason as a notice.
  useDialogRequest("latex", saveLatex, !!editor);
  useDialogRequest("reading", () => setDialog("reading"));
  const [pageEstimate, setPageEstimate] = useState(false);
  useEffect(() => { setPageEstimate(readPageEstimate()); return watchPageEstimate(setPageEstimate); }, []);
  const [gutterOn, setGutterOn] = useState(true);
  useEffect(() => { setGutterOn(readGutter()); return watchGutter(setGutterOn); }, []);
  // ED-OGL-15: the reading view keeps the sheet read-only whatever the editor state says (EditorPageWork vetoes editing too).
  const writeOk = live(editor) && state.editable && !readingMode?.active;
  const resumeEdit = useLastEdit(editor, documentId, writeOk);
  const showUnderline = hasUnderline(editor, underlineAvailable, confirmedWorkSchemaVersion);
  const onUnderline = useCallback(() => {
    if (writeOk) toggleUnderline(editor, underlineAvailable, confirmedWorkSchemaVersion);
  }, [editor, writeOk, underlineAvailable, confirmedWorkSchemaVersion]);
  useEffect(() => {
    if (showUnderline && writeOk && editor) return listenUnderlineKey(editor, onUnderline);
  }, [editor, showUnderline, writeOk, onUnderline]);
  // ED-OGL-17: Precrtano (v5), Indeks and Eksponent (v4, v5) and Ukloni oblikovanje; each checked again at the click.
  const formatCommands: Partial<ToolbarCommands> = {
    ...(formatMarkOffered(editor, "strike", confirmedWorkSchemaVersion) ? { toggleStrike: () => { if (writeOk) toggleFormatMark(editor, "strike", confirmedWorkSchemaVersion); } } : {}),
    ...(formatMarkOffered(editor, "sub", confirmedWorkSchemaVersion) ? { toggleSub: () => { if (writeOk) toggleFormatMark(editor, "sub", confirmedWorkSchemaVersion); } } : {}),
    ...(formatMarkOffered(editor, "sup", confirmedWorkSchemaVersion) ? { toggleSup: () => { if (writeOk) toggleFormatMark(editor, "sup", confirmedWorkSchemaVersion); } } : {}),
    ...(cleanOffered(editor) ? { clearFormatting: () => { if (writeOk) clearFormatting(editor); } } : {}),
    // Only where the service takes an underline at all.
    ...(hasUnderline(editor, underlineAvailable, confirmedWorkSchemaVersion) && textLookOffered(editor, "underlineStyle", confirmedWorkSchemaVersion)
      ? { openUnderlineStyle: () => { if (writeOk) setTextLook("underline"); } } : {}),
    ...(textLookOffered(editor, "textColor", confirmedWorkSchemaVersion) ? { openTextColor: () => { if (writeOk) setTextLook("color"); } } : {}),
    ...(textLookOffered(editor, "textColor", confirmedWorkSchemaVersion) && lastTextColor()
      ? { applyLastTextColor: () => { if (writeOk) setTextColor(editor, lastTextColor(), confirmedWorkSchemaVersion); } } : {}),
  };
  useWorkPartLinks(editor, writeOk, openWorkParts);
  const toast = useStudentToast();
  const look = useCarryLook(editor, writeOk, toast);
  const code = useCodeBlockHost(editor, confirmedWorkSchemaVersion, undefined, toast);
  const marks = useMarkerClick(editor, writeOk, () => toolbarCommands(editor), () => richBlocks.open(RICH_BLOCK_IDS[0]));
  // ED-CIJELI: Tablica, Prijelom stranice, Inačica odlomka and Marker (v4 works; grey with the reason elsewhere).
  const blocks = useInsertBlocks(editor, confirmedWorkSchemaVersion, toast);
  // The export's window is loaded when it is asked for, not with the editor (IDE-B6).
  const [Evidence, setEvidence] = useState<{ readonly Export: ComponentType<{ documentId: string }> } | null>(null);
  useEffect(() => {
    if (dialog !== "evidence" || Evidence) return;
    void import("../../student/evidence/EvidenceExport").then(
      (m) => setEvidence({ Export: m.default }),
      () => { setDialog(null); toast(toolNotLoaded, "error"); },
    );
  }, [dialog, Evidence, toast]);
  const smith = useLazyTool(() => import("../smith/SmithDialog"), editor, toast);
  const mohr = useLazyTool(() => import("../mohr/MohrDialog"), editor, toast);
  const startComment = () => {
    if (!live(editor)) return;
    if (editor.state.selection.empty) { toast(toolbarBehaviourHr.commentNeedsSelection); return; }
    requestPanel("comments");
    askComment("");
  };
  // ED-KRUG-01: an insertion waits for a cursor in the text while something is marked there (text-focus.ts).
  const overHidden = () => {
    if (!live(editor) || !writesOverHidden(editor)) return false;
    toast(editorCommandsHr.allTools.caret, "error");
    return true;
  };
  const editVariant = (keep: boolean) => {
    if (!live(editor)) return;
    if (keep) {
      if (!selectionInUse(editor)) { toast(editorCommandsHr.allTools.caret, "error"); return; }
      if (keepParagraphVariant(editor)) toast("Zadržana je prikazana inačica. Ostale su obrisane.");
      return;
    }
    const current = currentParagraph(editor);
    if (!current || current.from === current.to) return;
    editor.chain().setTextSelection({ from: current.from, to: current.to }).focus().run();
    requestPanel("comments");
    askComment("Pitanje mentoru: koja je inačica ovog odlomka bolja?");
  };
  const changePending = useRef(false);
  const openFind = useOpenFind();
  const runSelectionAction = useSelectionActions(editor, assignmentId ?? workPartsKey, confirmedWorkSchemaVersion);
  const reading = useEditorReading(editor);
  const readingActive = reading.state === "reading" || reading.state === "paused";
  // ED-30: the bar's tool choice and look, kept in this browser (toolbar-prefs).
  // Read after mount, so the server's markup and the first client render agree.
  const [prefs, setPrefs] = useState<ToolbarPrefs>(DEFAULT_PREFS);
  useEffect(() => { setPrefs(loadPrefs()); }, []);
  const onPrefs = (next: ToolbarPrefs) => { setPrefs(next); savePrefs(next); };
  // ED-31: the text size on the screen, kept in this browser (text-size); read after mount like the prefs.
  // The status bar's "- 100 % +" is the same state (text-size.ts), so both always show one size.
  const zoom = useSyncExternalStore(subscribeZoom, zoomNow, () => DEFAULT_ZOOM);
  useEffect(() => { applyZoom(zoom); }, [zoom]);
  const onZoom = (direction: -1 | 1) => {
    const next = stepZoom(zoom, direction);
    if (next === zoom) return;
    saveZoom(next); toast(zoomToast(next));
  };
  const onZoomTo = (percent: number) => {
    const next = snapZoom(percent / 100);
    if (next === zoom) return;
    saveZoom(next); toast(zoomToast(next));
  };
  // ED-44: the app's own light or dark ("Ljuska"); read after mount, as the inline theme script set it.
  const [shell, setShellTheme] = useState<ShellTheme>("dark");
  // Also follows the status bar's theme icon, which changes `data-theme` on <html> too.
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setShellTheme(currentShell(root, localStore));
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => watch.disconnect();
  }, []);
  // "Čisti tekst": read after mount, as the shell theme is.
  const [clean, setCleanText] = useState(false);
  useEffect(() => { const on = readClean(document.documentElement, localStore); setCleanText(on); setClean(document.documentElement, localStore, on); }, []);
  // ED-CIJELI (text2.js t2Clean): Ctrl+Alt+H and the palette's "Čisti tekst" switch it with the toast the prototype gives.
  const toggleClean = useCallback(() => {
    const next = setClean(document.documentElement, localStore, !readClean(document.documentElement, localStore));
    setCleanText(next);
    toast(next ? toolbarBehaviourHr.cleanOn : toolbarBehaviourHr.cleanOff);
  }, [toast]);
  // ED-71: "Sadržaj na listu", kept for this person and work (sheet-toc); off on the server's markup.
  const tocKey = sheetTocKeyOf(workPartsKey);
  const sheetToc = useSyncExternalStore(subscribeSheetToc, () => readSheetToc(tocKey), () => false);
  // ED-OGL-24: the sample's "Sadržaj" turns the box on and tells what the export will carry ("Sadržaj pri izvozu"); it
  // never hides it (that stays in Prikaz), so a second ask shows the same list.
  useToolbarActionRequest("sheetToc", () => { if (!sheetToc) setSheetToc(tocKey, true); requestTocExport(); });
  // toolbar2.js CMD: the next and the previous change since the last send, from Uredi and from the palette.
  const stepChange = useCallback((direction: 1 | -1) => {
    if (!documentId || !editor || editor.isDestroyed || changePending.current) return;
    changePending.current = true;
    void goToNextSubmittedChange(editor, documentId, direction)
      .then((message) => { if (message) toast(message); })
      .finally(() => { changePending.current = false; });
  }, [documentId, editor, toast]);
  // ED-POB-76: the palette's choice among a paragraph's variants, offered while the cursor stands in one.
  useToolbarActionRequest("variantKeep", () => editVariant(true), !!state.variantGroup);
  useToolbarActionRequest("variantAsk", () => editVariant(false), !!state.variantGroup);
  useToolbarActionRequest("nextChange", () => stepChange(1), !!editor && !!documentId);
  useToolbarActionRequest("prevChange", () => stepChange(-1), !!editor && !!documentId);
  // DIKTAT-GOVOR-WEB-LOGIKA: null (no item, no command) unless our server offers dictation for this work.
  const dictation = useDictation({ editor, documentId, writable: writeOk, say: toast });
  useToolbarActionRequest("dictate", () => dictation?.toggle(), dictation !== null && !dictation.disabled);
  // The palette's "Posebni znak" opens the same dialog as the Umetni menu's item.
  useToolbarActionRequest("characters", () => setDialog("characters"), writeOk);
  // ED-OGL-3b: "Izmjene od zadnje predaje" and "Stil citiranja" in Svi alati open the dialogs of the View menu.
  useToolbarActionRequest("diff", () => setDialog("diff"), Boolean(documentId));
  useToolbarActionRequest("structure", () => setDialog("missingStructure"), writeOk && !newSkeletonState.enabled);
  useToolbarActionRequest("citation", () => setDialog("citation"));
  // ED-OGL-3C: the sample's Umetanje and Oblikovanje entries in "Svi alati" run what Umetni and the tool buttons run.
  const pageBreakItem = blocks.items.find((i) => i.id === "pageBreak");
  // A formula asked for by name (Ctrl+K, "/", Svi alati) switches its add-on back on.
  const formulaWanted = () => { if (!addons.formulaOn) keepAddonChoice(assignmentId ?? documentId ?? workPartsKey, "formula", true); };
  const openFormula = (kind: "block" | "inline") => { formulaWanted(); formula.open(kind); };
  const sampleC = useSampleCAnswers({ editor, writeOk, schemaVersion: confirmedWorkSchemaVersion, coverRules: pageFormat.coverRules,
    link: { run: () => { if (editor) startLink(editor); }, enabled: linkAvailable(editor) },
    formula: { run: () => openFormula("block"), enabled: formula.availability.enabled },
    inlineFormula: { run: () => openFormula("inline"), enabled: formula.availability.enabled },
    chem: { run: () => { formulaWanted(); formula.openChem(); }, enabled: workTools.includes("chem") && formula.chem.enabled },
    codeBlock: { run: () => code.open(code.inBlock), enabled: (addons.codeOn || code.inBlock) && code.availability.enabled },
    pageBreak: { run: () => blocks.run("pageBreak"), enabled: !!pageBreakItem && !pageBreakItem.disabled },
    workParts: { run: () => openWorkParts(null), enabled: true },
    marker: { run: () => setMarkerOpen(true), enabled: markerSupported },
    editTable: { run: () => { if (!table.edit()) toast(tableHr.editNotInTable, "error"); }, enabled: writeOk } });
  // ED-99: "Tipografija dok tipkam", on until switched off; the server's markup shows it on.
  const typo = useSyncExternalStore(subscribeTypingTypography, () => typingTypographyOn(), () => true);
  // ED-PRAVOPIS: read on every switch, load or dictionary change; the count is read with the editor's state.
  useSyncExternalStore(subscribeSpelling, spellingVersion, () => 0);
  const spelling = activeSpelling();
  const openCrossReference = v3.openInsert ? () => v3.openInsert?.("crossReference") : undefined;
  // ED-46 (P2-18): "/fusnota" and "/ref" open the same dialogs as Umetni, and only when Umetni would.
  // ED-94: "/fraza" opens Fraze, as Umetni › Fraza does.
  useOfferSlashCommands(editor, {
    ...(writeOk && v3.openInsert ? { fusnota: () => v3.openInsert?.("footnote"), ref: () => v3.openInsert?.("crossReference"),
      refer: (id: string) => { v3.insertReference?.(id); } } : {}),
    ...(writeOk ? { fraza: () => setDialog("phrases") } : {}),
    ...(writeOk && table.availability.enabled ? { tablica: () => table.open() } : {}),
    ...(writeOk && image.availability.enabled ? { slika: () => image.open() } : {}),
  });
  useEffect(() => {
    if (!writeOk) return;
    const onEvent = (event: Event) => { event.preventDefault(); toggleClean(); };
    document.addEventListener(CLEAN_TOGGLE_EVENT, onEvent);
    const stop = listenCleanKey(toggleClean);
    return () => { document.removeEventListener(CLEAN_TOGGLE_EVENT, onEvent); stop(); };
  }, [writeOk, toggleClean]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    return registerEditorToolbarActions(editor, {
      table: writeOk && table.availability.enabled ? () => table.open() : undefined,
      image: writeOk && image.availability.enabled ? () => image.open() : undefined,
      docx: documentId ? () => { askWordDownload(); } : undefined,
    });
  }, [editor, writeOk, table, image, documentId]);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !writeOk) return;
    return offerToolForms(editor, { insertTable: table.availability.enabled ? table.insert : undefined, footnote: v3.footnote });
  }, [editor, writeOk, table, v3.footnote]);
  const facultyRules = formatRules?.kind === "ready" ? formatRules.faculty : null;
  useEffect(() => (editor && facultyRules ? offerToolRules(editor, facultyRules) : undefined), [editor, facultyRules]);
  // NAR-6: Ctrl+Alt+0–3 where AltGr gives those keys other characters.
  useEffect(() => {
    if (!writeOk || !editor || editor.isDestroyed) return;
    return listenHeadingKey(editor, (style) => toolbarCommands(editor).setBlock(style));
  }, [writeOk, editor]);
  // ED-93: Ctrl+Alt+M, the comment on the selection the tool tip and the right-click menu name.
  useEffect(() => {
    if (!writeOk || !editor || personal) return;
    return listenCommentKey(editor, () => toast(toolbarBehaviourHr.commentNeedsSelection));
  }, [writeOk, editor, toast, personal]);
  // ED-127: the link dialog for the selection (or the link at the caret), from Umetni and from Ctrl+Shift+K (ED-T2).
  const startLink = useCallback((on: Editor) => {
    const onLink = linkActive(on);
    if (onLink) on.commands.extendMarkRange("link");
    const { from, to } = on.state.selection;
    // ED-OGL-4: with nothing selected the dialog asks for the link's text too (the sample's "Tekst").
    setLinkAt({ doc: on.state.doc, from, to, href: (on.getAttributes("link").href as string | undefined) ?? "", text: from === to ? "" : linkTextOf(on, { from, to }), onLink });
  }, []);
  useEffect(() => {
    if (!writeOk || !editor || !linkAvailable(editor)) return;
    return listenLinkKey(editor, () => startLink(editor));
  }, [writeOk, editor, startLink]);
  const breakPage = useEffectEvent(() => { blocks.run("pageBreak"); });
  const breaksPages = writeOk && !!pageBreakItem && !pageBreakItem.disabled;
  useEffect(() => (editor && breaksPages ? listenPageBreakKey(editor, () => breakPage()) : undefined), [editor, breaksPages]);

  const needsAssignment = personal ? toolbarBehaviourHr.needsAssignment : undefined;
  // Capture the caret before the palette takes focus, not in its delayed onPick callback.
  const [insertMenu, setInsertMenu] = useState<{ origin: TableOrigin | null } | null>(null);
  const [quickTable, setQuickTable] = useState<TableOrigin | null>(null);
  const closeQuickTable = useCallback(() => setQuickTable(null), []);
  const chapterOffered = useDialogOffered("chapter");
  const off: OffContext = { writable: writeOk, hasSelection: !state.selectionEmpty, inQuote: state.quote, academic: (confirmedWorkSchemaVersion ?? 1) >= 3 };
  const insert: MenuRow[] = withOffReasons(withPendingInserts([
    ...(chapterOffered ? [{ id: "chapter", label: leftHr.addChapter.title, disabled: !writeOk }] : []),
    // ED-92: Navod opens the source list at the caret (as "@"), Novi izvor the quick source dialog (as "@ › Dodaj").
    { id: "cite", label: t.toolbar.insertItems.cite, disabled: !writeOk || personal, hint: needsAssignment },
    { id: "newSource", label: t.toolbar.insertItems.newSource, disabled: !writeOk || personal, hint: needsAssignment },
    { id: "table", label: t.toolbar.insertItems.table, disabled: !writeOk || !table.availability.enabled, hint: table.availability.enabled ? undefined : table.availability.reason },
    { id: "quickTable", label: tableHr.quick, disabled: !writeOk || !table.availability.enabled || !insertMenu?.origin,
      hint: !table.availability.enabled ? table.availability.reason : tableHr.quickCaret },
    // ED-OGL-4: the sample's "Uredi tablicu"; whether the caret is in a table is read on the click.
    { id: "editTable", label: tableHr.editMenu, disabled: !writeOk || !table.availability.enabled, hint: table.availability.enabled ? undefined : table.availability.reason },
    { id: "footnote", label: t.toolbar.insertItems.footnote, disabled: !writeOk || !v3.openInsert },
    { id: "xref", label: crossReferenceMessages.title, disabled: !writeOk || !v3.openInsert },
    // Switched off in "Dodaci editora": hidden, as in the prototype.
    ...(addons.formulaOn ? [
    { id: "formula", label: formulaHostHr.insertBlock, disabled: !writeOk || !formula.availability.enabled, hint: formula.availability.enabled ? undefined : formula.availability.reason },
    { id: "inlineFormula", label: formulaHostHr.insertInline, disabled: !writeOk || !formula.availability.enabled, hint: formula.availability.enabled ? undefined : formula.availability.reason },
    // ED-128: as in the prototype, only in a field with chemistry (the profile's `chem` tool).
    ...(workTools.includes("chem")
      ? [{ id: "chem", label: formulaHostHr.insertChem, disabled: !writeOk || !formula.chem.enabled, hint: formula.chem.enabled ? undefined : formula.chem.reason }]
      : []),
    ] : []),
    // Switched off in "Dodaci editora": hidden, but a block the caret is in can still be edited.
    ...(addons.codeOn || code.inBlock ? [
      { id: "codeBlock", label: code.inBlock ? codeBlockHr.edit : codeBlockHr.insert, disabled: !writeOk || !code.availability.enabled, hint: code.availability.enabled ? undefined : code.availability.reason },
    ] : []),
    // ED-CIJELI (C-56, C-67): Okvir and Strani jezik, disabled with the reason on a work that is not v4.
    ...richBlocks.items.map((i) => ({ ...i, disabled: i.disabled || !writeOk })),
    { id: "image", label: t.toolbar.insertItems.image, disabled: !writeOk || !image.availability.enabled, hint: image.availability.enabled ? undefined : image.availability.reason },
    // Tablica and Inačica odlomka are main's own items above and below (TableHost, paragraph-tools); only Prijelom stranice is added here.
    ...blocks.items.filter((i) => i.id === "pageBreak").map((i) => ({ ...i, disabled: i.disabled || !writeOk, label: insertBlocksHr.pageBreak })),
    // ED-POB-123: head and foot by section; only a work whose headings can keep one.
    ...(editor?.schema.nodes.heading?.spec.attrs?.section ? [{ id: "running", label: pagedHr.running.title, disabled: !writeOk }] : []),
    { id: "smith", label: smithMenuLabel, disabled: !writeOk || !image.availability.enabled, hint: image.availability.enabled ? undefined : image.availability.reason },
    { id: "mohr", label: mohrMenuLabel, disabled: !writeOk || !image.availability.enabled, hint: image.availability.enabled ? undefined : image.availability.reason },
    { id: "reviewHeader", label: quoteBlocksHr.reviewHeader, disabled: !writeOk },
    { id: "hole", label: t.toolbar.insertItems.hole, disabled: !writeOk },
    { id: "importText", label: importTextLabel, disabled: !writeOk },
    ...(dialogOffered("import") ? [{ id: "importFile", label: importHostHr.open, disabled: !writeOk }] : []),
    { id: "phrase", label: t.toolbar.insertItems.phrase, disabled: !writeOk },
    { id: "variant", label: t.toolbar.insertItems.variant, disabled: !writeOk || (confirmedWorkSchemaVersion !== 4 && confirmedWorkSchemaVersion !== 5), hint: confirmedWorkSchemaVersion === 4 || confirmedWorkSchemaVersion === 5 ? undefined : insertBlocksHr.disabledSchema },
    // ED-127: the prototype's acLink and acLinkDel; v4 works only, as the mark is there only.
    // Whether the caret is in a link is read on the click: the snapshot does not follow the caret.
    { id: "link", label: linkHr.insert, disabled: !writeOk || !linkAvailable(editor), hint: linkAvailable(editor) ? undefined : linkHr.unavailable },
    { id: "unlink", label: linkHr.remove, disabled: !writeOk || !linkAvailable(editor), hint: linkAvailable(editor) ? undefined : linkHr.unavailable },
    { id: "workParts", label: workPartsMessages.title, disabled: !writeOk },
    { id: "newSkeleton", label: newWorkSkeletonMessages.menu, disabled: !writeOk || !newSkeletonState.enabled, hint: newSkeletonState.enabled ? undefined : newSkeletonState.reason },
    { id: "missingStructure", label: missingStructureHr.menu, disabled: !writeOk || newSkeletonState.enabled, hint: newSkeletonState.enabled ? "Prazan rad dobiva Kostur novog rada." : undefined },
    { id: "fillHole", label: fillHoleHr.menu, disabled: !writeOk },
    { id: "skeleton", label: skeletonMessages.menu, disabled: !writeOk || !skeletonState.enabled, hint: skeletonState.enabled ? undefined : skeletonState.reason },
    { id: "characters", label: t.toolbar.specialChar, disabled: !writeOk },
  ]), off);
  const edit: MenuRow[] = withOffReasons<MenuRow>([
    { kind: "heading", label: "Uredi" },
    { id: "find", label: editorCommandsHr.findAndReplace, hint: "Ctrl+F", disabled: !openFind },
    { id: "stash", label: toolbarBehaviourHr.menuStash, hint: "označeni tekst", disabled: !writeOk || state.selectionEmpty },
    { id: "sentenceUp", label: sentenceMenuHr.up, hint: "Alt+↑", disabled: !writeOk },
    { id: "sentenceDown", label: sentenceMenuHr.down, hint: "Alt+↓", disabled: !writeOk },
    // ED-POB-81: whole blocks, also a selected table, picture, formula, code or page break.
    ...BLOCK_ACTIONS.map((id) => ({ id, label: editorCommandsHr[id], hint: editorCommandsHr.blockHint, disabled: !writeOk })),
    { kind: "heading", label: t.toolbar.convert },
    { id: "toQuote", label: t.toolbar.convertItems.toQuote, hint: "uvučeno, bez navodnika", disabled: !writeOk || state.quote || state.selectionEmpty },
    { id: "fromQuote", label: t.toolbar.convertItems.fromQuote, hint: "vraća navodnike", disabled: !writeOk || !state.quote },
    { id: "toFootnote", label: selectionToFootnoteHr.label, disabled: !writeOk || state.selectionEmpty || (confirmedWorkSchemaVersion ?? 1) < 3 },
    ...(state.variantGroup ? [
      { id: "keep-variant", label: toolbarBehaviourHr.contextVariantKeep, hint: "ostale se brišu" },
      { id: "ask-variant", label: toolbarBehaviourHr.contextVariantAsk },
    ] : []),
    { kind: "heading", label: "Uz pisanje" },
    { id: "shape", label: pregledHr.oblik, hint: "duljine u odlomku" },
    ...(reading.state !== "unsupported" ? [
      { id: "read", label: readingActive ? addonsMessages.readStop : addonsMessages.read, hint: "odlomak s kursorom" },
    ] : []),
  ], off);
  // The app's own reading controls, after the prototype's entries of Uredi.
  const readExtras: MenuRow[] = reading.state === "unsupported" ? [] : readingActive
    ? [{ id: "read-pause", label: reading.state === "paused" ? readAloudHr.resume : readAloudHr.pause }]
    : withOffReasons<MenuRow>([{ id: "read-selection", label: readAloudHr.selection, disabled: state.selectionEmpty }, { id: "read-work", label: readAloudHr.work }], off);
  const chars = [...recent, ...SPECIAL_CHARS.filter((ch) => !recent.includes(ch))]
    .map((ch): Item => ({ id: `char:${ch}`, label: `${glyphOf(ch)}  ${t.toolbar.specialChars[ch] ?? ""}`, disabled: !writeOk }));
  const view: MenuRow[] = [
    { id: "writing-help", label: "Pomoć u tekstu", hint: toolbarBehaviourHr.viewHelpHint },
    { kind: "heading", label: "List" },
    ...sheetItems(theme === "dark" ? "dark" : "light"),
    { kind: "heading", label: "Aplikacija" },
    ...shellItems(shell),
    { kind: "heading", label: "Veličina teksta na zaslonu" },
    ...textSizeItems(zoom),
    { kind: "heading", label: "Na zaslonu" },
    ...viewItems(clean, sheetToc),
    // ED-POB-71: only where the page draws the second view of the work.
    ...(editor && documentId && !personal ? [{ id: "splitView", label: `${splitOpen ? "✓ " : ""}${splitHr.menu}`, hint: splitHr.menuHint }] : []),
    ...(dialogOffered("marks") ? [{ id: "viewMarks", label: marksHr.legend.open }] : []),
    // Prototype toolbar2.js 124: offered only where the gutter can be drawn (wider than 1050 px).
    ...(typeof window !== "undefined" && showGutter(window.innerWidth) ? [{ id: "viewGutter", label: `${gutterOn ? "✓ " : ""}${marksHr.gutterToggle}` }] : []),
    ...(typeof window !== "undefined" && showGutter(window.innerWidth) ? [paged
      ? { id: "viewPageEstimate", label: marksHr.pages.toggle, disabled: true, hint: pagedHr.estimateHint }
      : { id: "viewPageEstimate", label: `${pageEstimate ? "✓ " : ""}${marksHr.pages.toggle}` }] : []),
    { kind: "heading", label: "Pisanje" },
    ...spellingItems(spelling ? menuState(spelling, editor) : null, editorSpellingHr.next),
    { id: "viewAddons", label: editorAddonsHr.title, hint: editorAddonsHr.menuHint },
    typoItem(typo),
    { kind: "heading", label: toolbarBehaviourHr.viewPagesGroup },
    { id: "viewPages", label: `${paged ? "✓ " : ""}${pagedHr.menu}` },
    { id: "a4", label: `${pageView === "a4" ? "✓ " : ""}${pagedHr.print}` },
    // ED-POB-70: 1250 is TWO_PAGES_MIN_WIDTH; the view itself is loaded only when opened.
    ...(editor && paged && typeof window !== "undefined" && window.innerWidth >= 1250 ? [{ id: "twoPages", label: pagedHr.twoPages }] : []),
    ...(documentId && writeOk ? [{ id: "resumeEdit", label: "Vrati se na zadnje mjesto pisanja" }] : []),
    ...(editor ? [{ id: "formatMarks", label: writingView.marks ? "Sakrij znakove oblikovanja ¶" : "Prikaži znakove oblikovanja ¶" }] : []),
    ...(editor && paged ? [{ id: "compactGaps", label: writingView.compact ? "Prikaži margine između listova" : "Sakrij margine između listova" }] : []),
    ...(editor ? [{ id: "jumpPage", label: statusHostHr.pageJump.title }] : []),
    { id: "pageFormat", label: pagesMessages.formatTitle },
    { kind: "heading", label: "Traka" },
    { id: "customise", label: toolbarBehaviourHr.customise },
    { id: "viewShortcuts", label: toolbarBehaviourHr.viewShortcuts, hint: "Ctrl+/" },
    { id: "guide", label: "Vodič", hint: "obilazak sučelja" },
    // The app's own items, not in the prototype's Prikaz.
    { kind: "separator" },
    { id: "first-sentence-help", label: "Prva rečenica" },
    { id: "recorded-help", label: "Što se bilježi" },
    { id: "readingSettings", label: readingSettingsHr.menu },
    { id: "viewFirstLines", label: toolbarBehaviourHr.viewFirstLines },
    { id: "viewShape", label: oglAlatiHr.sentence.menuEntry, disabled: !editor },
    { id: "viewDiff", label: toolbarBehaviourHr.viewDiff, disabled: !editor || !documentId },
    { id: "viewInlineDiff", label: editor && inlineChangesShown(editor) ? toolbarBehaviourHr.inlineDiffHide : toolbarBehaviourHr.inlineDiffShow, disabled: !editor || !documentId },
    { id: "viewHistory", label: toolbarBehaviourHr.viewHistory },
    ...(["stats", "timer", "notes"] as const).filter((name) => dialogOffered(name)).map((name) => ({ id: `dialog:${name}`, label: dialogsBHr[name].title })),
    // ED-TRAKA-GORE (Daniel 12. 12.): the one top bar has no view switch; open mentor comments here.
    { id: "viewMentor", label: mentorActionHr.comments },
    { id: "viewPrint", label: t.toolbar.exportItems.print },
    { id: "draftStructure", label: "Nacrt rada" },
    { id: "citationSettings", label: workPartsMessages.citationTitle },
    ...(dialogOffered("rules") ? [{ id: "viewRules", label: editorCommandsHr.rules, hint: editorCommandsHr.rulesHint }] : []),
  ];
  const ownOnly = (rows: MenuRow[]) => (personal ? rows.filter((row) => !("id" in row) || !ASSIGNMENT_ONLY.has(row.id)) : rows);
  const overflowTools = (
    <>
      {live(editor) && isEditorV5(editor) && <Menu label={alignHr.alignment} tool="align"
        items={PARAGRAPH_ALIGNMENTS.map((id) => ({ id, label: `${state.alignment === id ? "✓ " : ""}${alignHr[id]}`, disabled: !writeOk || state.alignment === null }))}
        onSelect={(id) => {
          const align = PARAGRAPH_ALIGNMENTS.find((a) => a === id);
          if (align && writeOk) alignSelection(editor, align);
        }} />}
      {/* The framed toolbar separates the panel toggle from history and keeps Navod and Umetni together. */}
      <span data-tool-sep={inBar ? "leading" : ""} aria-hidden="true" />
      <Button tone="quiet" data-tool="cite" title={needsAssignment ?? toolbarBehaviourHr.barCiteTip} disabled={!writeOk || personal}
        onClick={() => { if (writeOk) insertSourceAction(editor, "cite"); }}>{toolbarBehaviourHr.barCite}</Button>
      <Button tone="quiet" data-tool="footnote" title={t.toolbar.insertItems.footnote} disabled={!writeOk || !v3.openInsert}
        onClick={() => { if (!overHidden()) v3.openInsert?.("footnote"); }}>{t.toolbar.insertItems.footnote}</Button>
      <Button tone="quiet" data-tool="table" title={table.availability.enabled ? t.toolbar.insertItems.table : table.availability.reason} disabled={!writeOk || !table.availability.enabled}
        onClick={() => { if (!overHidden()) table.open(); }}>{t.toolbar.insertItems.table}</Button>
      {!personal && <Button tone="quiet" data-tool="comment" title={toolbarBehaviourHr.barCommentTip} aria-keyshortcuts="Control+Alt+M" disabled={!writeOk}
        onClick={startComment}>{toolbarBehaviourHr.barComment}</Button>}
      <Button tone="quiet" data-tool="char" title={t.toolbar.specialChar} disabled={!writeOk}
        onClick={() => { if (!overHidden()) setDialog("characters"); }}>{t.toolbar.specialChar}</Button>
      <Button tone="quiet" data-tool="hole" title={toolbarBehaviourHr.barHoleTip} disabled={!writeOk}
        onClick={() => { if (writeOk && !overHidden()) insertHole(editor); }}>{toolbarBehaviourHr.barHole}</Button>
      {/* ED-102: "Oznake", paragraphs marked to come back to, only in this browser. */}
      <ToolbarBookmarks editor={editor} work={workPartsKey} toast={toast} />
      {!inBar && <span data-tool-sep="" aria-hidden="true" />}
      <Menu label={t.toolbar.insert} tool="insert" onOpen={() => setInsertMenu({ origin: quickTableOrigin(editor) })}
        items={[]} onSelect={() => {}} />
      <InsertPalette open={insertMenu !== null} title={t.toolbar.insert} onClose={() => setInsertMenu(null)}
        entries={insert.filter((r): r is Item => !("kind" in r))} onPick={(id) => {
        if (WRITES_OVER.has(id) && overHidden()) return;
        if (id === "cite" || id === "newSource") { if (writeOk) insertSourceAction(editor, id); }
        else if (id === "chapter" && writeOk) requestDialog("chapter");
        else if (id === "footnote") v3.openInsert?.("footnote");
        else if (id === "xref") v3.openInsert?.("crossReference");
        else if (id === "workParts" && writeOk) openWorkParts(null);
        else if (id === "formula" || id === "inlineFormula") formula.open(id === "formula" ? "block" : "inline");
        else if (id === "chem") formula.openChem();
        else if (id === "codeBlock" && writeOk) code.open(code.inBlock);
        else if ((id === "box" || id === "language") && writeOk) richBlocks.open(id);
        else if (id === "image" && writeOk) image.open();
        else if (id === "mohr" && writeOk) mohr.open(assignmentIdFromPath(window.location.pathname));
        else if (id === "table" && writeOk) table.open();
        else if (id === "quickTable" && insertMenu?.origin) setQuickTable(insertMenu.origin);
        else if (id === "editTable" && writeOk) { if (!table.edit()) toast(tableHr.editNotInTable, "error"); }
        else if (id === "skeleton" && writeOk) setDialog("skeleton");
        else if (id === "newSkeleton" && writeOk) setDialog("newSkeleton");
        else if (id === "missingStructure" && writeOk) setDialog("missingStructure");
        else if (id === "fillHole" && writeOk) { if (hasHoleToFill(editor)) setDialog("fillHole"); else toast(fillHoleHr.none, "error"); }
        else if (id === "pageBreak") blocks.run(id);
        else if (id === "running" && writeOk) setDialog("running");
        else if (id === "hole") insertHole(editor);
        else if (id === "reviewHeader" && writeOk && editor) { if (insertReviewHeader(editor)) toast(quoteBlocksHr.reviewDone); }
        else if (id === "smith" && writeOk) smith.open(assignmentIdFromPath(window.location.pathname));
        else if (id === "phrase" && writeOk) setDialog("phrases");
        // Codex review of 1724e833: "Uvoz postojećeg teksta" is an item of Umetni, so Umetni opens it.
        else if (id === "importText" && writeOk) requestImportText();
        else if (id === "importFile" && writeOk) requestDialog("import");
        else if (id === "variant" && live(editor)) {
          toast(addParagraphVariant(editor) ? insertBlocksHr.variantDone : "Postavite kursor u odlomak s tekstom.");
        }
        else if (id === "characters" && writeOk) setDialog("characters");
        else if (id === "link" && writeOk && editor) startLink(editor);
        // ED-OGL-12: as the sample's removeLink, a caret in a link removes it, otherwise the list of the work's links opens.
        else if (id === "unlink" && writeOk && editor) { if (removeLink(editor)) toast(linkHr.removed); else setUnlinkOpen(true); }
      }} />
      {unlinkOpen && editor && <UnlinkDialog links={listLinks(editor)} onClose={() => setUnlinkOpen(false)}
        onPick={(span) => { setUnlinkOpen(false); if (removeLinkAt(editor, span)) toast(linkHr.removed); else toast(linkHr.noLink, "error"); }} />}
      <Menu label="Uredi" tool="convert"
          items={ownOnly([
          ...edit,
          ...(dictation ? [{ id: "dictate", label: dictation.label, hint: addonsMessages.dictateHint, disabled: dictation.disabled }] : []),
          { id: "self-note", label: statusHostHr.selfNote.open, hint: "za sljedeći put", disabled: !assignmentId },
          { id: "next-change", label: "Sljedeća promjena", hint: "od zadnjeg slanja", disabled: !editor || !documentId },
          { id: "history", label: toolbarBehaviourHr.viewHistory },
          // Not in the prototype's Uredi: the reverse step and the reading scopes.
          { kind: "separator" },
          { id: "prev-change", label: "Prethodna promjena", hint: "od zadnjeg slanja", disabled: !editor || !documentId },
          ...readExtras,
        ])} onSelect={(id) => {
        if (id === "find") openFind?.();
        else if (id === "history") requestWorkHistory();
        else if (id === "stash") runSelectionAction("stash");
        else if (id === "shape") { requestPanel("review"); requestPregledView("oblik"); }
        else if (id === "read" && editor && !editor.isDestroyed) {
          if (readingActive) readingOf(editor).stop();
          else readingOf(editor).read("paragraph");
        }
        else if (id === "read-selection" && editor && !editor.isDestroyed) readingOf(editor).read("selection");
        else if (id === "read-work" && editor && !editor.isDestroyed) readingOf(editor).read("work");
        else if (id === "read-pause" && editor && !editor.isDestroyed) {
          if (reading.state === "paused") readingOf(editor).resume();
          else readingOf(editor).pause();
        }
        // After the menu has given the focus back, so the cursor is the one in the text.
        else if (id === "dictate") setTimeout(() => dictation?.toggle(), 0);
        else if (id === "self-note" && assignmentId) requestSelfNote(assignmentId);
        else if (id === "next-change") stepChange(1);
        else if (id === "prev-change") stepChange(-1);
        else if (id === "keep-variant" || id === "ask-variant") editVariant(id === "keep-variant");
        else if (id === "fromQuote" && live(editor)) {
          if (!selectionInUse(editor)) toast(editorCommandsHr.allTools.caret, "error");
          else if (!quoteToParagraph(editor)) toast("Postavite kursor u blok-citat.");
        }
        // ED-POB-76: the same action as the right click and the palette, once the menu has given the focus back.
        else if ((id === "toQuote" || id === "toFootnote") && writeOk) setTimeout(() => runSelectionAction(id), 0);
        else if (isBlockAction(id) && writeOk) setTimeout(() => { requestSelectionAction(id); }, 0);
        // ED-129: after the menu has given the focus back, so the caret is the one in the text.
        else if ((id === "sentenceUp" || id === "sentenceDown") && writeOk) setTimeout(() => {
          const moved = moveSentenceFromMenu(editor, id === "sentenceUp" ? "up" : "down");
          if (moved !== "done") toast(sentenceMenuHr[moved]);
        }, 0);
      }} />
      {/* Prototype index.html 50: Fraze after the convert menu. */}
      {/* ED-101: what still waits in the text, and "Pošalji mentoru" with the list before sending. */}
      <ToolbarCounters editor={editor} assignmentId={assignmentId} canSend={!personal} />
      {/* ED-34 (P2-9): "Traži" as in the prototype's bar, also on a submitted work; it opens the row Ctrl+F opens. */}
      <span data-toolbar-spacer="" aria-hidden="true" />
      {openFind && <Button tone="quiet" data-find-open="" data-tool="find" aria-keyshortcuts="Control+F Meta+F"
        title={`${editorCommandsHr.findAndReplace} (Ctrl+F)`} onClick={openFind}>{editorCommandsHr.find}</Button>}
      <Menu label={t.toolbar.view} tool="view" items={ownOnly(view)} onSelect={(id) => {
        if (id === "citationSettings") setDialog("citation");
        else if (id === "writing-help") openHelp?.("writing");
        else if (id === "first-sentence-help") openHelp?.("firstSentence");
        else if (id === "recorded-help") openHelp?.("recorded");
        else if (id === "viewFocus") toggleFocusMode();
        else if (id === "customise") document.querySelector("[data-student-tools]")?.dispatchEvent(new Event("ductura:customise-toolbar"));
        else if (id === "guide") requestEditorGuide();
        else if (id === "readingSettings") setDialog("reading");
        else if (id === "jumpPage" && editor) requestPageJump(editor);
        else if (id === "pageFormat") setDialog("pageFormat");
        else if (id === "resumeEdit") { if (!resumeEdit()) toast("Još nema zapamćenog mjesta pisanja."); }
        else if (id === "formatMarks") writingView.toggleMarks();
        else if (id === "compactGaps") writingView.toggleCompact();
        else if (id === "splitView") setSplitOpen(!splitOpen);
        else if (id === "viewPages") togglePages();
        else if (id === "a4") toggleA4();
        else if (id === "twoPages") setTwoPages(true);
        else if (id === "structure") requestStructureRail();
        else if (id === "draftStructure") setDialog("structure");
        else if (id === "viewDiff") setDialog("diff");
        else if (id === "viewInlineDiff" && editor && documentId) {
          if (inlineChangesShown(editor)) hideInlineChanges(editor);
          else void showInlineChanges(editor, documentId).then((notice) => { if (notice) toast(notice); });
        }
        else if (id === "viewAddons") setDialog("addons");
        else if (id === "viewPrint") askPrintPreview();
        else if (id === "cleanText") toggleClean();
        else if (id === "viewToc") setSheetToc(tocKey, !sheetToc);
        else if (id === "viewRules") requestDialog("rules");
        else if (id === "viewMarks") requestDialog("marks");
        else if (id === "viewGutter") keepGutter(!gutterOn);
        else if (id === "viewPageEstimate") keepPageEstimate(!pageEstimate);
        else if (id === "viewTypo") toast(setTypingTypography(!typo) ? toolbarBehaviourHr.typoOn : toolbarBehaviourHr.typoOff);
        else if (id === "spellToggle") { const c = activeSpelling(); if (c) toast(toggleSpelling(c)); }
        else if (id === "spellNext") { const c = activeSpelling(); if (c && editor && !editor.isDestroyed) toast(goToNext(editor, c)); }
        else if (id === "viewHistory") requestWorkHistory();
        else if (id.startsWith("dialog:")) requestDialog(id.slice(7) as "stats" | "timer" | "notes");
        // ED-MENTOR-POGLED: the same Mentor action as the draft top bar.
        else if (id === "viewMentor") requestPanel("comments");
        else if (id === "viewShortcuts") requestShortcutList();
        else if (id === "viewShape") requestDialog("shape");
        else if (id === "viewFirstLines") { requestPanel("review"); requestPregledView("nacrt"); }
        else if (id === "textSmaller" || id === "textLarger") onZoom(id === "textSmaller" ? -1 : 1);
        else if (id === "shell:dark" || id === "shell:light") setShellTheme(setShell(document.documentElement, localStore, id === "shell:light" ? "light" : "dark"));
        else if (id === "dark" || id === "light") setSheetTheme(id);
      }} />
      <Menu label={t.toolbar.export} tool="export" items={[
        { kind: "heading", label: toolbarBehaviourHr.exportHeading },
        { id: "exportDialog", label: oglAlatiHr.export.menuEntry },
        ...exportMenuItems(editor).map((item) => (item.id === "docx" ? { ...item, disabled: !documentId } : item)), latexMenuItem(editor, confirmedWorkSchemaVersion, latexStyle),
        evidenceMenuItem(documentId),
        // The prototype's muted note (.pad.muted).
        { kind: "note", label: toolbarBehaviourHr.exportNote },
      ]}
        onSelect={(id) => {
          if (id === "exportDialog") requestDialog("export");
          else if (id === "docx") askWordDownload();
          else if (id === "print") askPrintPreview();
          else if (id === "latex") saveLatex();
          else if (id === "txt") toast(downloadWorkText(editor) ? toolbarBehaviourHr.txtStarted : toolbarBehaviourHr.txtFailed);
          else if (id === "copy") void copyWorkText(editor).then((ok) => toast(copyToastText(ok)));
          else if (id === "evidence" && documentId) setDialog("evidence");
        }} />
      <FocusToolButton />
      {trailingTools}
    </>
  );
  return (
    <>
      <EditorToolbarHost state={{ ...toolbarStateOf(state, state.numbered), underline: state.underline,
        strike: state.strike, sub: state.sub, sup: state.sup, look: look.active,
        underlineStyle: state.underlineStyle, textColor: state.textColor,
        formatOff: { ...state.formatOff, ...state.textLookOff, textColorLast: state.textLookOff.textColor } }}
        commands={{ ...toolbarCommands(editor), ...(showUnderline ? { toggleUnderline: onUnderline } : {}), ...formatCommands, carryLook: look.press,
          ...(openStyle ? { openStyle } : {}) }}
        label={KEPT_TOOLBAR_LABEL} labels={KEPT_LABELS} omit={readingMode?.active ? [...omittedTools(editor), ...READING_OMIT] : omittedTools(editor)}
        marker={{ id: "marker", label: addonsMessages.markerTitle, icon: "paragraph", popup: "dialog",
          disabled: !writeOk || !markerSupported, pressed: state.marker !== undefined,
          onSelect: () => setMarkerOpen(true) }}
        behaviour={{
          undoText: state.undoName ? undoSentence(state.undoName) : undefined,
          prefs, onPrefs, fit: true, intro: state.editable ? "write" : "locked",
          place: state.citation !== null ? { kind: "citation" } : state.object ? { kind: state.object } : state.variantGroup ? { kind: "variant" } : cursorPlaceOf(state),
          hideContext: hiddenContextActions(Boolean(openCrossReference)),
          onContextAction: (id) => {
            if (id === "variant.keep" || id === "variant.ask") editVariant(id === "variant.keep");
            else if ((id === "quote.back" || id === "citation.remove") && live(editor) && !selectionInUse(editor)) toast(editorCommandsHr.allTools.caret, "error");
            else if (id === "object.edit" && live(editor) && !blockInUse(editor)) toast(editorCommandsHr.allTools.caret, "error");
            else if (id === "object.remove" && live(editor) && !objectInUse(editor)) toast(editorCommandsHr.allTools.caret, "error");
            else if (id === "heading.xref" && overHidden()) return;
            else if (id === "citation.open") requestDialog("cite");
            else if (id === "citation.remove") {
              if (live(editor)) removeCitationAtCursor(editor);
            }
            else if (id === "object.edit" || id === "object.remove") runObjectAction(editor, id, () => table.edit());
            else runContextAction(editor, id, openCrossReference);
          },
          overflowTools: readingMode?.active
            ? <ReadingTools editor={editor} zoom={zoom} onZoom={onZoom} onZoomTo={onZoomTo} trailingTools={trailingTools} />
            : overflowTools,
          phoneMore: [
            ...(editor && assignmentId ? [{ id: "lekta", label: "Lekta" }] : []),
            ...(readingMode ? [{ id: "reading-view", label: toolbarBehaviourHr.readingView }] : []),
            ...(editor && !editor.isDestroyed ? [{ id: "words", label: `${countTextWords(editor.state.doc.textBetween(0, editor.state.doc.content.size, " ", " "))} ${pluralHr(countTextWords(editor.state.doc.textBetween(0, editor.state.doc.content.size, " ", " ")), "riječ", "riječi", "riječi")}`, readOnly: true }] : []), { id: "self-note", label: statusHostHr.selfNote.open, readOnly: !assignmentId }],
          onPhoneMore: (id) => {
            if (id === "lekta") setDialog("lekta");
            if (id === "reading-view") readingMode?.change(true);
            if (id === "self-note" && assignmentId) requestSelfNote(assignmentId);
          },
          foldAlways: inBar,
        }} />
      <Dialog sheet open={markerOpen} title={addonsMessages.markerTitle} onClose={() => setMarkerOpen(false)}>
        <MarkerPalette current={state.marker}
          onPick={applyMarker} onRemove={() => applyMarker(null)} />
      </Dialog>
      <TextLookDialog look={textLook} editor={editor} version={confirmedWorkSchemaVersion} onClose={() => setTextLook(null)} />
      {sampleC}
      {dialog === "parts" && editor && <EditorWorkParts editor={editor} storageKey={workPartsKey} initialPart={partTarget} onClose={() => setDialog(null)} />}
      {dialog === "missingStructure" && editor && <MissingStructureDialog editor={editor} profile={workProfile} onClose={() => setDialog(null)} onDone={(n) => toast(missingStructureHr.done(n))} />}
      {dialog === "fillHole" && editor && <FillHoleDialog onClose={() => setDialog(null)} onSave={(text) => {
        const store = typeof window === "undefined" ? null : window.localStorage;
        setDialog(null);
        if (fillHole(editor, text, store, documentId ?? "")) toast(fillHoleHr.done); else toast(fillHoleHr.none, "error");
      }} />}
      {dialog === "newSkeleton" && editor && <NewWorkSkeletonDialog editor={editor} assignmentId={assignmentId} profile={workProfile} onClose={() => setDialog(null)} onDone={() => toast(newWorkSkeletonMessages.done)} />}
      {dialog === "skeleton" && editor && <SkeletonDialog editor={editor} profile={workProfile} onClose={() => setDialog(null)} />}
      {dialog === "structure" && (
        <Dialog sheet open title={toolbarBehaviourHr.viewStructure} onClose={() => setDialog(null)}>
          <DraftPanelHost editor={editor as unknown as TocEditor | null} workId={workPartsKey} />
        </Dialog>
      )}
      {dialog === "evidence" && documentId && <Dialog sheet open title={toolbarBehaviourHr.exportEvidence} onClose={() => setDialog(null)}>
        {Evidence && <Evidence.Export documentId={documentId} />}
      </Dialog>}
      {dialog === "diff" && <SubmittedChangesDialog changes={submittedChanges} font={editor ? fontOfSheet(editor) : undefined} onClose={() => setDialog(null)}
        onShow={(block) => { setDialog(null); if (editor) requestAnimationFrame(() => jumpToChangedBlock(editor, block)); }}
        onSubmit={assignmentId && writeOk ? () => {
          setDialog(null);
          requestAnimationFrame(() => { if (!requestSubmitDialog()) goToStudentPage(`/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`, "/predaja"); });
        } : undefined}
        onHistory={workHistoryOffered() ? () => { setDialog(null); requestAnimationFrame(() => { requestWorkHistory(); }); } : undefined} />}
      {dialog === "addons" && <EditorAddonsDialog work={assignmentId ?? documentId ?? workPartsKey} tools={workTools} choices={addons.choices} profileLabel={workProfile?.label} onClose={() => setDialog(null)} />}
      {dialog === "phrases" && editor && <PhrasesDialog onClose={() => setDialog(null)}
        onPick={(phrase) => { setDialog(null); setTimeout(() => { insertPhrase(editor, phrase); }, 0); }} />}
      <Dialog open={dialog === "characters"} sheet title={t.toolbar.specialChar} onClose={() => setDialog(null)}>
        <div className={oglStyles.palette}>
        {chars.map(({ id, label }) => <button key={id} type="button" className={oglStyles.soft} onClick={() => {
          const ch = id.slice("char:".length);
          setDialog(null);
          if (!insertChar(editor, ch)) return;
          const next = pushRecent(recent, ch);
          setRecent(next);
          writeRecent(next);
        }}>{label}</button>)}
        </div>
      </Dialog>
      {linkAt && editor && <LinkDialog initial={linkAt.href} initialText={linkAt.text} onClose={() => setLinkAt(null)}
        onRemove={linkAt.onLink ? () => {
          if (!writeOk || !live(editor) || editor.state.doc !== linkAt.doc) return "stale";
          if (!removeLinkAt(editor, linkAt) || editor.state.doc === linkAt.doc) return "refused";
          setLinkAt(null);
          toast(linkHr.removed);
          return true;
        } : undefined}
        onSave={(href, text) => {
          if (!writeOk || !live(editor) || editor.state.doc !== linkAt.doc) return "stale";
          const done = applyLink(editor, href, linkAt, text);
          if (done === "invalid") return false;
          // A command may run even when a transaction filter refuses its changes.
          if (done !== "done" || editor.state.doc === linkAt.doc) return "refused";
          setLinkAt(null);
          toast(linkHr.done);
          return true;
        }} />}
      {dialog === "running" && editor && <RunningDialog editor={editor} onClose={() => setDialog(null)} />}
      {dialog === "citation" && <EditorCitationSettings onClose={() => setDialog(null)} />}
      {dialog === "lekta" && editor && assignmentId && <LektaDialog key={assignmentId} editor={editor} writable={writeOk}
        schemaVersion={confirmedWorkSchemaVersion} format={pageFormat} read={formatRules} commitFix={commitLektaFix}
        onClose={() => setDialog(null)} />}
      {dialog === "pageFormat" && <PageFormatDialog format={pageFormat} onClose={() => setDialog(null)}>
        {editor && <SectionPreview key={workPartsKey} editor={editor} />}
      </PageFormatDialog>}
      <ExportTocDialog editor={editor as unknown as TocEditor | null} />
      <PagedSheet editor={editor} format={pageFormat} mode={pageView} toc={sheetToc} zoom={zoomPercent(zoom)} assignmentId={assignmentId} titlePage={!personal}
        titlePageTemplateId={formatRules === null ? undefined : formatRules.kind === "ready" ? formatRules.faculty?.titlePageTemplateId ?? null : null} />
      {twoPages && editor && <Suspense fallback={null}><TwoPages editor={editor} onClose={() => setTwoPages(false)} /></Suspense>}
      {/* Always mounted: it creates the reading store, which puts the saved data-reading-* on <html> after a refresh. */}
      <ReadingSettingsDialog open={dialog === "reading"} onClose={() => setDialog(null)} view={{
        shell, onShell: (v) => setShellTheme(setShell(document.documentElement, localStore, v)),
        sheet: theme, onSheet: (v) => setSheetTheme(v),
        zoomPercent: zoomPercent(zoom), canSmaller: canStep(zoom, -1), canLarger: canStep(zoom, 1), onZoom, onZoomTo,
        toggles: [
          { id: "toc", label: toolbarBehaviourHr.viewToc, checked: sheetToc, onToggle: () => setSheetToc(tocKey, !sheetToc) },
          { id: "clean", label: toolbarBehaviourHr.viewCleanText, checked: clean, onToggle: toggleClean },
          { id: "typo", label: toolbarBehaviourHr.viewTypo, checked: typo, onToggle: () => toast(setTypingTypography(!typo) ? toolbarBehaviourHr.typoOn : toolbarBehaviourHr.typoOff) },
          { id: "gutter", label: marksHr.gutterToggle, checked: gutterOn, onToggle: () => keepGutter(!gutterOn) },
          ...(!paged ? [{ id: "pageEstimate", label: marksHr.pages.toggle, checked: pageEstimate, onToggle: () => keepPageEstimate(!pageEstimate) }] : []),
          { id: "paged", label: pagedHr.menu, checked: paged, onToggle: togglePages },
          { id: "a4", label: pagedHr.print, checked: pageView === "a4", onToggle: toggleA4 },
          ...(editor ? [{ id: "formatMarks", label: readingSettingsHr.marks, checked: writingView.marks, onToggle: writingView.toggleMarks }] : []),
          ...(editor && paged ? [{ id: "compactGaps", label: readingSettingsHr.compact, checked: writingView.compact, onToggle: writingView.toggleCompact }] : []),
        ],
      }} />
      {v3.dialog}
      {formula.dialog}
      {code.dialog}
      {richBlocks.dialog}
      {marks.dialog}
      {table.dialog}
      {quickTable && <QuickTableGrid origin={quickTable} editor={editor} enabled={writeOk && table.availability.enabled}
        insert={table.insert} onClose={closeQuickTable} />}
      {image.ui}
      <CaptionHost editor={editor} />
      {blocks.dialog}
      <QuoteLengthNote editor={editor} />
      {smith.node}
      {mohr.node}
    </>
  );
}
