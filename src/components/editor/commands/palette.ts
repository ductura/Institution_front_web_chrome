import type { Editor } from "@tiptap/react";
import type { Command } from "@ductura/ui";
import { numberedHeadings } from "@/editor";
import { canSortBlocks, sortBlocks } from "../../../../packages/editor-core/src/outline/sort-blocks";
import { selectionInUse } from "../../../../packages/app/src/host/editor/text-focus";
import { ORDERED_ITEM } from "../../../../packages/editor-core/src/lists/ordered-item";
import { displayKeys, SHORTCUTS, shortcutHint } from "./shortcut-definitions";
import { onMac } from "./shortcuts";
import { currentShortcutSettings } from "./shortcut-settings";
import { messagesHr as t } from "@/lib/i18n/messages.hr";

import { citationRange, insertCitation } from "../citations/citation-document";
import { canGoBack, canGoForward, goBack, goForward } from "../crossref/jump-trail";
import { toggleFocusMode } from "../layout-prefs/focus-mode";
import { requestStructureRail } from "../layout-prefs/structure-rail";
import { documentSources } from "../sources/proofs/proof-sources";
import { requestWorkCompare, requestWorkHistory, workHistoryOffered } from "./work-history-event";
import { dialogOffered, requestDialog } from "./dialog-request";
import { FOCUS_EXIT_TITLE } from "./command-glyphs";
import { readingSettingsHr } from "../../../../packages/app/src/host/editor/reading-settings/messages.hr";
import { leftHr } from "../../../../packages/app/src/host/editor/left/messages.hr";
import { dialogsBHr } from "../../../../packages/app/src/host/editor/dialogs-b/messages.hr";
import { requestToolbar } from "./toolbar-request";
import { requestToolbarAction, toolbarActionOffered } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { activeSpelling } from "../../../../packages/app/src/host/editor/spelling/active-spelling";
import { goToNext, toggleSpelling } from "../spelling";
import { requestWritingSession } from "../../../../packages/app/src/host/editor/writing-session/session-request";
import { requestImportText } from "../../../../packages/app/src/host/editor/import-text/import-text-request";
import { requestRevisionAction } from "../review/revision-action";
import { BLOCK_STYLES, stateOf, TOOLS } from "../EditorToolbarFor";
import { copyText, insertHole } from "../toolbar-menu";
import { editorSpellingHr } from "../spelling/messages.hr";
import { editorCommandsHr as text } from "./messages.hr";
import { COMMANDS } from "./registry";
import { groupOf } from "./palette-groups";
import { sampleDoorsA } from "./palette-sample-a";
import { sheetEntries } from "./palette-sheet";
import { SAMPLE_COMMANDS, sampleEntryId, type SampleCommand } from "./sample-commands";
import { sampleDoorsB } from "./palette-sample-b";
import { sampleDoorsC } from "./palette-sample-c";
import { readingOf } from "../../../../packages/app/src/host/editor/read-aloud/ReadAloudHost";
import { addParagraphVariant } from "../../../../packages/app/src/host/editor/toolbar/paragraph-tools";
import { moveSentenceFromMenu } from "../../../../packages/app/src/host/editor/sentence/sentence-menu";
import { linkActive, removeLink } from "../../../../packages/app/src/host/editor/link/link-commands";
import { requestHelpView } from "../help/help-request";
import { requestOglView } from "./ogl-view-request";
import { requestPanel } from "../layout-prefs/open-panel";
import { askPrintPreview } from "../print-export/print-event";
import { requestCommentStep } from "../../../../packages/app/src/host/editor/comments/comment-step";
import { askComment } from "../../../../packages/app/src/host/editor/comments/ask-comment";
import { slashCommandsOf } from "../../../../packages/app/src/host/editor/slash-commands";
import { BLOCK_ACTIONS, requestSelectionAction } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { requestCleanToggle } from "../../../../packages/app/src/host/editor/toolbar/clean-key";
import { addonsMessages } from "../addons/messages.hr";
import { dictationRunning } from "../addons/dictation/running";
import { builtIn } from "../triggers/items";
import { editorTriggersHr } from "../triggers/messages.hr";
import { workOriginOf } from "../../../../packages/app/src/host/editor/sources-mention/mention-commands";
import { insertSourceAction } from "../../../../packages/app/src/host/editor/sources-mention/new-source-request";

type Action = Command & { run?: () => void };
const UNDERLINE = SHORTCUTS.find(({ id }) => id === "underline")!;
type EditorToolActions = Partial<Record<"table" | "image" | "docx", () => void>>;
const editorToolbarActions = new WeakMap<Editor, EditorToolActions>();

export function registerEditorToolbarActions(editor: Editor, actions: EditorToolActions) {
  editorToolbarActions.set(editor, actions);
  return () => { if (editorToolbarActions.get(editor) === actions) editorToolbarActions.delete(editor); };
}

/** Opens one of the toolbar's own menus (`data-tool`) as a click on its button would, for entries the palette shares with it. */
function openToolbarMenu(tool: string): void {
  const button = document.querySelector<HTMLElement>(`[data-tool="${tool}"] button[aria-haspopup], button[data-tool="${tool}"][aria-haspopup]`);
  button?.focus();
  button?.click();
}

/**
 * What a submitted (read-only) work still offers: reading, finding, viewing and exporting, as the prototype's
 * palette in its read mode (toolbar2.js, flag "smije i kad je rad predan"). Focus mode stays (WEB-1605).
 */
const READABLE = new Set(["tab:sources", "tab:comments", "tab:review", "tab:work", "tab:assistant", "shortcuts", "find", "findList", "jumpBack", "jumpForward", "history", "rules", "compare", "customise", "focus", "copy", "outline", "docx", "print"]);

/** `focusOn`: focus mode is on, so the focus entry offers the way out (ED-OGL-15, as the tool row's button). */
export function paletteActions(editor: Editor, showShortcuts: () => void, openFind?: () => void, focusOn = false, say: (text: string) => void = () => {}): Action[] {
  const state = stateOf(editor);
  // A switched-off shortcut is not promised beside its command.
  const shortcuts = currentShortcutSettings();
  const keyHint = (id: string) => shortcutHint(id, shortcuts, onMac());
  const action = (id: string, label: string, run?: () => void, hint?: string, disabled = !run): Action => ({
    id, label, run, hint, disabled, // A read-only work has no Pisanje: its structure view stands under Pregled, as the sample lists it.
    group: !state.editable && id === "outline" ? "Pregled" : groupOf(id, text.palette),
  });
  const edit = (fn: () => void) => () => {
    if (!editor.isDestroyed && editor.isEditable) fn();
  };
  // ED-92: what Umetni offers runs from here too, through the same doors; the palette closes first (later()).
  const offered = slashCommandsOf(editor);
  const tools = editorToolbarActions.get(editor);
  // What the page does not offer just now says so, and not what it would do.
  const unless = (offers: boolean, hint?: string, node?: string) => offers ? hint : node && !editor.schema.nodes[node] ? text.sample.newSchema : text.sample.notHere;
  const later = (fn?: () => void) => fn && (() => { setTimeout(fn, 0); });
  const selected = !editor.state.selection.empty;
  // Umetni offers a footnote only for a confirmed schema with academic atoms.
  // Moving selected text into one also needs a single block that accepts it.
  const { $from, $to } = editor.state.selection;
  const footnote = editor.schema.nodes.footnote;
  const canMoveToFootnote = !!offered.fusnota && !!footnote && selected && $from.sameParent($to)
    && $from.parent.type.name !== "heading" && $from.parent.canReplaceWith($from.index(), $to.index(), footnote);
  const { doc: sortDoc, selection: sortSelection } = editor.state;
  // NAR-8: names, keys and the rule of use of these come from the registry.
  const spot = { editable: state.editable, selected, quote: state.quote, footnote: canMoveToFootnote };
  const { toQuote, toFootnote, stash, cut } = COMMANDS;
  const sortable = state.editable && selected && canSortBlocks(editor.state);
  const numbered = SHORTCUTS.find(({ id }) => id === "numberedList");
  // NAR-1: underline runs from here wherever Mod+U does (underline-tool.ts marks the sheet): the service takes it for this work.
  const underlined = !editor.isDestroyed && editor.view.dom.dataset.underlineShortcut === "true" && editor.schema.marks.underline;
  const commands = [
    action("shortcuts", text.shortcuts, showShortcuts, keyHint("shortcuts")),
    action("find", text.findAndReplace, openFind, keyHint("find")),
    ...(canGoBack(editor) ? [action("jumpBack", text.jumpBack, later(() => { goBack(editor); }), keyHint("jumpBack"))] : []),
    ...(canGoForward(editor) ? [action("jumpForward", text.jumpForward, later(() => { goForward(editor); }), keyHint("jumpForward"))] : []),
    ...(dialogOffered("findReplace") ? [action("findList", text.findList, later(() => { requestDialog("findReplace"); }))] : []),
    ...(dialogOffered("chapter") ? [action("chapter", leftHr.addChapter.title, later(edit(() => { requestDialog("chapter"); })))] : []),
    // ED-16 (NF2-P14): the one history dialog, offered only where a host knows the document.
    ...(dialogOffered("reading") ? [action("reading", readingSettingsHr.menu, later(() => { requestDialog("reading"); }))] : []),
    ...(workHistoryOffered() ? [action("history", text.history, () => { requestWorkHistory(); })] : []),
    // STUD-7: the prototype's left tools Statistika rada, Vrijeme za pisanje and Moje bilješke, offered where the work page mounts them.
    ...(["stats", "timer", "notes"] as const).filter((name) => dialogOffered(name)).map((name) => action(name, dialogsBHr[name].title, later(() => { requestDialog(name); }))),
    ...TOOLS.filter(({ key }) => key !== "blockStyle").map((tool) => action(
      tool.key, tool.label, edit(() => tool.run(editor)), tool.keys ?? keyHint(tool.key === "bulletItem" ? "bulletList" : tool.key),
      !state.editable || !(tool.enabled?.(state) ?? true),
    )),
    ...(numbered && editor.schema.nodes[ORDERED_ITEM] ? [action(numbered.id, numbered.label, edit(() => {
      editor.chain().focus().toggleNode(ORDERED_ITEM, "paragraph").run();
    }), displayKeys(numbered))] : []),
    ...(underlined ? [action("underline", UNDERLINE.label, edit(() => { editor.chain().focus().toggleMark("underline").run(); }), displayKeys(UNDERLINE), !state.editable)] : []),
    ...BLOCK_STYLES.map((style) => action(style.key, style.label, edit(() => style.run(editor)), undefined, !state.editable)),
    action(toQuote.id, toQuote.name, later(edit(() => { requestSelectionAction("toQuote"); })),
      state.quote ? text.sample.notHere : text.selectedText, !toQuote.usable(spot)),
    // ED-CIJELI (toolbar2.js CMD: stash, toFn, t2Clean): the selection actions of the bubble, and "Čisti tekst".
    action(stash.id, stash.name, later(edit(() => { requestSelectionAction("stash"); })), text.selectedText, !stash.usable(spot)),
    // ED-KRUG-01: the mouse's way to the cut of Ctrl+X.
    action(cut.id, cut.name, later(edit(() => { requestSelectionAction("cut"); })), selected ? cut.keys!(onMac()) : text.selectedText, !cut.usable(spot)),
    action(toFootnote.id, toFootnote.name, later(edit(() => { requestSelectionAction("toFootnote"); })),
      unless(!!offered.fusnota, selected && !canMoveToFootnote ? text.sample.notHere : text.selectedText, "footnote"),
      !toFootnote.usable(spot)),
    // ED-POB-99: the whole paragraph or paragraphs as a heading, a list, a quote, a box or a table.
    action("convert", text.convert, later(edit(() => { requestSelectionAction("convert"); })), text.blockHint, !state.editable),
    action("toTable", text.toTable, later(edit(() => { requestSelectionAction("toTable"); })), text.toTableHint, !state.editable),
    ...(["sortBlocksUp", "sortBlocksDown"] as const).map((id) => action(id, text[id], later(edit(() => {
      if (!selectionInUse(editor) || editor.state.doc !== sortDoc || !sortSelection.eq(editor.state.selection)) return;
      sortBlocks(editor, id === "sortBlocksDown");
      editor.commands.focus();
    })), sortable ? text.sortOrder : text.sortSelection, !sortable)),
    ...BLOCK_ACTIONS.map((id) => action(id, text[id], later(edit(() => { requestSelectionAction(id); })), text.blockHint, !state.editable)),
    ...(["caseUp", "caseLow", "caseFirst"] as const).map((id) => action(id, text[id], later(edit(() => { requestSelectionAction(id); })), text.selectedText, !state.editable || !selected)),
    action("cleanText", text.cleanText, edit(() => { requestCleanToggle(); }), keyHint("cleanText")),
    // ED-CIJELI (toolbar2.js CMD): the rest of the prototype's list. Each goes through a door the page already has; the ones
    // with none are shown disabled with the reason, never faked.
    action("specialChar", text.specialChar, later(() => { requestToolbarAction("characters"); }), unless(toolbarActionOffered("characters"), "„ ” … ° ×"), !state.editable || !toolbarActionOffered("characters")),
    // B42 (features.js help): opens the sample's "Smjernice za pisanje"; a page without that window gets the help settings.
    action("textHelp", text.textHelp, later(() => { if (!requestOglView("helpWriting")) requestHelpView("writing"); }), text.textHelpHint),
    ...(dialogOffered("rules") ? [action("rules", text.rules, later(() => { requestDialog("rules"); }), text.rulesHint)] : []),
    ...(workHistoryOffered() ? [action("compare", text.compare, later(() => { requestWorkCompare(); }), text.compareHint)] : []),
    action("firstSteps", text.firstSteps, later(() => openToolbarMenu("help")), text.firstStepsHint),
    action("customise", text.customise, later(() => { requestToolbar("customise"); })),
    // ED-CIJELI D78 (app.js aiText): the editor's own "Izjava o AI-ju" dialog.
    action("spellingToggle", text.spellingToggle, later(() => {
      const checker = activeSpelling();
      if (checker) say(toggleSpelling(checker));
    }), unless(!!activeSpelling()), !activeSpelling()),
    action("spellingNext", editorSpellingHr.next, later(() => {
      const checker = activeSpelling();
      if (checker && !editor.isDestroyed) say(goToNext(editor, checker));
    }), unless(!!activeSpelling()), !activeSpelling()),
    // ED-CIJELI owner decision 10 and defence skeleton: each goes through the part that owns it.
    action("writingStart", text.writingStart, later(() => { requestWritingSession("start"); })),
    action("writingEnd", text.writingEnd, later(() => { requestWritingSession("end"); })),
    action("defenceSkeleton", text.defenceSkeleton, later(() => { if (!requestOglView("defense")) requestPanel("work"); })),
    action("aiDeclaration", text.aiDeclaration, later(() => { requestRevisionAction("declaration"); })),
    // toolbar2.js CMD: "Poruka sebi" opens the work group (where the sealed note lives); the change steps wait for the mentor's review.
    action("noteSelf", text.noteSelf, later(edit(() => { requestPanel("work"); })), text.noteSelfHint, !state.editable),
    action("nextChange", text.nextChange, later(() => { requestToolbarAction("nextChange"); }), unless(toolbarActionOffered("nextChange"), text.changeHint), !toolbarActionOffered("nextChange")),
    action("prevChange", text.prevChange, later(() => { requestToolbarAction("prevChange"); }), unless(toolbarActionOffered("prevChange"), text.changeHint), !toolbarActionOffered("prevChange")),
    // toolbar2.js CMD: these need host state the palette cannot reach (comments card, sheet store); listed disabled with the reason.
    // ED-CIJELI: the comments card steps; it takes the request even if its group is only now opening.
    action("nextComment", text.nextComment, later(() => { requestPanel("comments"); requestCommentStep(1); }), text.commentStepHint),
    action("prevComment", text.prevComment, later(() => { requestPanel("comments"); requestCommentStep(-1); }), text.commentStepHint),
    action("sheetToc", text.sheetToc, later(() => { requestToolbarAction("sheetToc"); }), unless(toolbarActionOffered("sheetToc"), text.sheetTocHint), !toolbarActionOffered("sheetToc")),
    // DIKTAT-GOVOR-WEB-LOGIKA: listed only while the toolbar offers it (our server has dictation on), never grey.
    ...(state.editable && toolbarActionOffered("dictate")
      ? [action("dictate", dictationRunning() ? addonsMessages.dictateStop : addonsMessages.dictate, later(edit(() => { requestToolbarAction("dictate"); })), addonsMessages.dictateHint)] : []),
    action("hole", t.toolbar.insertItems.hole, edit(() => insertHole(editor)), text.holeHint, !state.editable),
    action("sourceHole", editorTriggersHr.command.izvor[0], edit(() => { builtIn.izvor(editor.chain().focus()).run(); }), editorTriggersHr.command.izvor[1], !state.editable),
    action("copy", text.copyWork, () => { void copyText(editor); }),
    action("cite", t.toolbar.insertItems.cite, edit(() => insertSourceAction(editor, "cite")), text.citeHint, !state.editable),
    action("newSource", t.toolbar.insertItems.newSource, edit(() => insertSourceAction(editor, "newSource")), text.newSourceHint, !state.editable),
    ...(["table", "image"] as const).map((key) => action(key, t.toolbar.insertItems[key], later(tools?.[key]), unless(!!tools?.[key], text.insertHint, key))),
    action("footnote", t.toolbar.insertItems.footnote, later(offered.fusnota), unless(!!offered.fusnota, text.insertHint, "footnote"), !state.editable || !offered.fusnota),
    action("xref", t.toolbar.insertItems.xref, later(offered.ref), unless(!!offered.ref, text.insertHint, "crossReference"), !state.editable || !offered.ref),
    // ED-122: Fraza opens "Fraze" through "/fraza" (ED-94), whenever the toolbar offers it.
    action("phrase", text.phrase, later(offered.fraza), unless(!!offered.fraza, text.phraseHint), !state.editable || !offered.fraza),
    // A comment stands on the selected text, as the selection bubble's Komentar.
    action("comment", text.comment, edit(() => { requestPanel("comments"); askComment(""); }), text.commentHint,
      !state.editable || !selected),
    action("focus", focusOn ? FOCUS_EXIT_TITLE : text.focus, () => toggleFocusMode(), focusOn ? "Esc" : keyHint("focus")),
    action("outline", text.outline, () => requestStructureRail(), keyHint("outline")),
    action("docx", t.toolbar.exportItems.docx, later(tools?.docx), unless(!!tools?.docx, text.docxHint)),
    action("importText", "Uvoz postojećeg teksta", later(edit(() => { requestImportText(); })), undefined, !state.editable),
    // ED-60: the file import, the same item as in Umetni, also where the toolbar is folded on a phone.
    ...(dialogOffered("import") ? [action("importFile", "Uvezi tekst iz datoteke", later(() => { requestDialog("import"); }), undefined, !state.editable)] : []),
    // toolbar2.js CMD (tbTab): the side bar's groups, one entry each, also for a submitted work.
    ...([["sources", text.tabSources], ["comments", text.tabComments], ["review", text.tabReview], ["work", text.tabWork], ["assistant", text.tabAssistant]] as const)
      .map(([group, label]) => action(`tab:${group}`, label, later(() => { requestPanel(group); }), text.sidebar)),
    // ED-POB-76: what the sheet offers on the chosen place, only where it applies.
    ...(state.editable ? sheetEntries(editor).map(([id, label, run, hint]) => action(id, label, later(edit(run)), hint)) : []),
    action("print", t.toolbar.exportItems.print, () => { askPrintPreview(); }, text.printHint),
  ];
  return [
    // ED-46 (P2-18): a submitted work lists only what it still allows, not a page of disabled writing tools.
    ...(state.editable ? [...commands, ...sampleActions(editor, commands, later, edit)] : commands.filter(({ id }) => READABLE.has(id))),
    // Chapters and sources come with a typed query only (prototype: "Poglavlja" and "Izvori" under the commands).
    ...numberedHeadings(editor.state.doc).filter(({ title }) => title).map(({ pos, title, number }): Action => ({
      id: `heading:${pos}`, group: text.chapters, label: `${number} ${title}`.trim(), hint: text.goTo, searchOnly: true,
      run: () => {
        if (!editor.isDestroyed) editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
      },
    })),
    ...(state.editable ? sourceActions(editor) : []),
  ];
}

/** A link or button of the page that answers a sample entry, read when the palette opens. */
const pageControl = (selector: string): HTMLElement | null =>
  typeof document === "undefined" ? null : document.querySelector<HTMLElement>(selector);

const TOOLBAR_MENU = (tool: string) => `[data-tool="${tool}"] button[aria-haspopup], button[data-tool="${tool}"][aria-haspopup]`;
const SUBMIT_LINK = 'a[href$="/predaja"]';

/** The reason a student reads beside a sample entry the page cannot run. */
function sampleHint(entry: SampleCommand): string {
  if (entry.ours) return text.sample.notHere;
  if (entry.reason === "izvan editora") return text.sample.outsideEditor;
  if (entry.reason?.startsWith("ED-OGL-POPISI")) return text.sample.newSchema;
  return text.notAvailable;
}

/**
 * ED-OGL-3: every entry of the sample's palette in its own group, where no command of ours already stands there. An
 * entry one of ours answers in another group (Novo poglavlje under Umetanje) runs that command; an entry with a door on
 * the page runs through it; the rest are listed disabled with the reason, never faked.
 */
function sampleActions(editor: Editor, commands: readonly Action[], later: (fn?: () => void) => (() => void) | undefined,
  edit: (fn: () => void) => () => void): Action[] {
  const present = new Map(commands.map((command) => [command.id, command]));
  const editable = editor.isEditable;
  const doors: Record<string, Pick<Action, "run" | "hint" | "disabled"> | undefined> = {
    origin: { run: later(workOriginOf(editor)) },
    lekta: dialogOffered("lekta") ? { run: later(() => { requestDialog("lekta"); }) } : undefined,
    page: dialogOffered("pageFormat") ? { run: later(() => { requestDialog("pageFormat"); }) } : undefined,
    export: pageControl(TOOLBAR_MENU("export")) ? { run: later(() => openToolbarMenu("export")) } : undefined,
    // The top bar's "Predaja rada": its click opens the submission dialog where the page holds one, else the steps.
    submit: pageControl(SUBMIT_LINK) ? { run: later(() => { pageControl(SUBMIT_LINK)?.click(); }) } : undefined,
    readAloud: { run: later(() => { if (!editor.isDestroyed) readingOf(editor).read("paragraph"); }), hint: text.sample.readAloudHint },
    variant: { run: later(edit(() => { addParagraphVariant(editor); })), hint: text.sample.cursorParagraph, disabled: !editable },
    sentenceUp: { run: later(edit(() => { moveSentenceFromMenu(editor, "up"); })), hint: "Alt+↑", disabled: !editable },
    sentenceDown: { run: later(edit(() => { moveSentenceFromMenu(editor, "down"); })), hint: "Alt+↓", disabled: !editable },
    unlink: { run: edit(() => { removeLink(editor); }), hint: text.sample.inLink, disabled: !editable || !linkActive(editor) },
    structure: { run: later(() => requestStructureRail()) },
    ...sampleDoorsB(later),
    ...sampleDoorsA(editor, later),
    ...sampleDoorsC(editor, later, edit),
  };
  return SAMPLE_COMMANDS.flatMap((entry): Action[] => {
    const own = entry.ours ? present.get(entry.ours) : undefined;
    if (own && own.group === entry.group) return [];
    const base = { id: sampleEntryId(entry), label: entry.name, group: entry.group };
    if (own) return [{ ...own, ...base }];
    const door = entry.ours ? undefined : doors[entry.id];
    if (door?.run) return [{ ...base, run: door.run, hint: door.hint, disabled: door.disabled ?? false }];
    if (door?.hint) return [{ ...base, hint: door.hint, disabled: true }];
    return [{ ...base, hint: sampleHint(entry), disabled: true }];
  });
}

/** "Izvori": each source of the work, found by author, year or title; Enter cites it where the cursor is. */
function sourceActions(editor: Editor): Action[] {
  const raw: unknown = editor.state.doc.attrs.sources;
  const titles = new Map((Array.isArray(raw) ? raw : []).flatMap((s: unknown) => {
    const source = s as { id?: unknown; title?: unknown } | null;
    return typeof source?.id === "string" && typeof source.title === "string" ? [[source.id, source.title] as const] : [];
  }));
  const cite = (sourceId: string) => {
    if (editor.isDestroyed || !editor.isEditable) return;
    const range = citationRange(editor.state);
    const tr = range && insertCitation(editor.state, range, sourceId, "");
    if (tr) editor.view.dispatch(tr);
    editor.commands.focus();
  };
  const canCite = citationRange(editor.state) !== null;
  return documentSources({ attrs: { sources: raw } } as never).map(({ id, label }): Action => {
    const title = titles.get(id);
    return {
      id: `source:${id}`, group: text.sources, searchOnly: true, disabled: !canCite,
      label: title && !label.includes(title) ? `${label}, ${title}` : label, hint: text.cite,
      run: () => cite(id),
    };
  });
}
