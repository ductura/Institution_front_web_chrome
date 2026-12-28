"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PickWindow, type PickDetail, type PickItem } from "@ductura/ui";
import type { Editor } from "@tiptap/react";

import { painterFor } from "../../../../packages/app/src/host/editor/toolbar/use-carry-look";
import { captionPlacesOf } from "../../../../packages/app/src/host/editor/page-format/caption-places";
import { pushRecent, readRecent, saveRecent, toolSections, type ToolCommand } from "./all-tools-logic";
import { sentenceTools } from "./sentence-tools";
import { workHits } from "./work-hits";
import { commandGlyph } from "./command-glyphs";
import { editorCommandsHr } from "./messages.hr";
import { currentShortcutSettings } from "./shortcut-settings";
import { onMac } from "./shortcuts";
import { footnoteText } from "../footnotes/footnote-text";
import { toolAbout } from "./tool-about";
import { FIRST_SIZE, NoteField, sizeText, TableGrid, toolFormsOf, type TableSize } from "./tool-forms";
import { toolKey } from "./tool-key";
import { toolLine } from "./tool-line";
import { useNoteField } from "../footnotes/use-note-field";
import { withToolNames } from "./tool-names";
import { paperFont, toolRule, toolRulesOf } from "./tool-rules";
import { toolSheet } from "./tool-sheets";
import { ALL_TOOLS, placeOf, TOOL_SHELVES, TOOL_TABS, type ToolTab } from "./tool-tabs";

const t = editorCommandsHr.allTools;
const LABELS = { search: t.search, placeholder: t.placeholder, close: t.close, back: t.title, tabs: t.tabs, empty: t.empty };

type Props = {
  open: boolean;
  /** The open work: its type and its faculty's rules stand on the small sheet. */
  editor?: Editor | null;
  commands: readonly ToolCommand[];
  /** Runs the chosen command; the window closes first. */
  onRun: (id: string) => void;
  onClose: () => void;
};

/** The sample's icon, decorative. */
const Glyph = ({ id }: { id: string }) => (
  <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: commandGlyph(id) }} />
);

/** SVI-ALATI (Daniel 25 Dec 2026): "Svi alati" on the shared PickWindow; what it lists is in all-tools-logic.ts. */
export function AllToolsDialog(props: Props) {
  return props.open ? <OpenTools {...props} /> : null;
}

// PickWindow closes on the first click. Keep the same option under the mouse for the second
// click, only for the student format painter. Keyboard and touch keep their immediate action.
function usePainterClick(editor: Editor | null, enabled: boolean) {
  const click = useRef<MouseEvent | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = () => {
    if (pending.current !== null) clearTimeout(pending.current);
    pending.current = null;
    click.current = null;
  };
  useLayoutEffect(() => {
    if (!editor || !enabled) return;
    const capture = (event: MouseEvent) => {
      if (event.detail !== 2) cancel();
      click.current = event;
    };
    document.addEventListener("click", capture, true);
    document.addEventListener("keydown", cancel, true);
    return () => {
      cancel();
      document.removeEventListener("click", capture, true);
      document.removeEventListener("keydown", cancel, true);
    };
  }, [editor, enabled]);
  return (run: (keep: boolean) => void) => {
    const event = click.current;
    if (!event?.eventPhase || !event.detail || ("pointerType" in event && event.pointerType !== "mouse")
        || !(event.target instanceof Element) || !event.target.closest('[role="option"]')) return false;
    const twice = event.detail === 2 && pending.current !== null;
    cancel();
    if (twice) run(true);
    else pending.current = setTimeout(() => { cancel(); run(false); }, 350);
    return true;
  };
}

function OpenTools({ open, editor = null, commands, onRun, onClose }: Props) {
  const [origin] = useState(() => editor && !editor.isDestroyed ? editor.state : null);
  const [rejected, reject] = useState<string>();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<ToolTab>(ALL_TOOLS);
  const [recent] = useState(readRecent);
  const [size, setSize] = useState<TableSize>(FIRST_SIZE);
  const [note, setNote] = useState("");
  const field = useNoteField();
  // The sample's own names where the command is the sample's; ours keep their label (tool-names.ts).
  const named = useMemo(() => {
    const now = currentShortcutSettings();
    return withToolNames(commands).map((command) => ({ command, ...toolLine(command, now, onMac()) }))
      .map(({ command, line, about }) => ({ ...command, keys: command.disabled ? undefined : line, note: command.searchOnly ? about : command.disabled ? line : undefined, said: about }));
  }, [commands]);
  const hits = useMemo(() => query.trim() && origin?.doc ? workHits(editor, query) : [], [editor, query, origin]);
  const sections = useMemo(() => {
    const ids = !query.trim() && tab === ALL_TOOLS ? sentenceTools(editor, named) : [];
    const keys = new Set(ids.map(toolKey));
    const context = ids.flatMap(id => named.filter(command => !command.disabled && command.id === id).slice(0, 1));
    const groups = toolSections(named.filter(command => !keys.has(toolKey(command.id))),
      { query, tab, recent, recentTitle: t.recent, bestTitle: t.best }) as { title: string; items: typeof named }[];
    if (context.length) groups.unshift({ title: t.sentence, items: context });
    return groups;
  }, [editor, named, query, tab, recent]);
  // A page without a submission (a skica) has no word of it: the tab there is only the way out of the app. A tab without tools is not shown.
  const handsIn = named.some((command) => toolKey(command.id) === "sample:submit");
  const tabs = TOOL_TABS.filter((one) => one.id === ALL_TOOLS || named.some((command) => !command.searchOnly && TOOL_SHELVES[placeOf(command.id, command.group).at]?.tab === one.id))
    .map((one) => (one.id === "predaj" && !handsIn ? { ...one, label: t.exportTab } : one));
  const choices = sections.map(({ title, items }) => ({
    title: !handsIn && title === "Predaj" ? t.exportTab : title,
    // ED-POB-104: the best matches stand apart from their headings, so each says where the tool is.
    items: items.map(({ id, label, keys, note, disabled, group, searchOnly }): PickItem => ({
      id, label, keys, disabled, icon: <Glyph id={id} />,
      note: note ?? (title === t.best && !searchOnly ? t.inGroup(TOOL_SHELVES[placeOf(id, group).at]!.title) : undefined),
    })),
  }));
  if (hits.length) choices.push({ title: t.workHits, items: hits.map(({ id, label, note }) => ({ id, label, note })) });
  const listed = choices.flatMap((section) => section.items);
  const rules = open ? toolRulesOf(editor) : null;
  const forms = open ? toolFormsOf(editor) : {};
  const noteFits = useMemo(() => open && (toolFormsOf(editor).footnote?.fits() ?? false), [open, editor]);
  const noteText = footnoteText(note);
  /** The entry of a tool in the window; none where the page does not offer it or the tool is grey. */
  const formOf = (id: string): Pick<PickDetail, "form" | "aside" | "wanting" | "about"> | null => {
    if (named.find((command) => command.id === id)?.disabled) return null;
    const key = toolKey(id);
    if (key === "table" && forms.insertTable) return { form: <TableGrid size={size} onSize={setSize} />, aside: sizeText(size), about: undefined };
    if (key === "footnote" && noteFits) return { form: <NoteField text={note} invalid={noteText === null} events={field.events} onText={setNote} />, aside: t.noteAt, about: undefined, wanting: !noteText };
    return null;
  };
  const painterClick = usePainterClick(editor, listed.some((item) => item.id === "bar:look" && !item.disabled));
  const beforeRun = (id: string) => {
    if (id === "bar:look" && editor && origin && painterFor(editor) && painterClick((keep) => {
      const paint = painterFor(editor);
      if (!paint || editor.isDestroyed || !editor.isEditable || editor.state.doc !== origin.doc ||
          !editor.state.selection.eq(origin.selection)) return;
      // Finish the dialog’s focus restoration before the painter returns focus to the sheet.
      flushSync(onClose);
      saveRecent(pushRecent(recent, id));
      paint(keep);
    })) return false;
    if (!formOf(id)) return true;
    if (editor && origin && !editor.isDestroyed && editor.isEditable &&
        editor.state.doc === origin.doc && editor.state.selection.eq(origin.selection)) {
      const ok = toolKey(id) === "table" ? forms.insertTable?.(size.rows, size.columns)
        : noteText && forms.footnote?.insert(noteText, field.whole());
      if (ok && editor.state.doc !== origin.doc) return true;
    }
    reject(id);
    return false;
  };
  const font = useMemo(() => (open ? paperFont(editor, rules) : undefined), [open, editor, rules]);

  return (
    <PickWindow open={open} title={t.title} labels={LABELS} query={query} onQuery={setQuery} tabs={tabs} tab={tab} onTab={(id) => setTab(id as ToolTab)}
      sections={choices} beforeRun={beforeRun}
      first={(listed.find((command) => !command.disabled) ?? listed[0])?.id}
      detail={(id) => {
        const hit = hits.find(one => one.id === id);
        if (hit) return { about: hit.note, action: t.jumpToHit };
        const [about, action] = toolAbout({ id }, named.find((command) => command.id === id)?.said);
        const form = formOf(id);
        const message = form && rejected === id ? { form: <>{form.form}<p role="alert">{t.insertFailed}</p></> } : {};
        return { about, action, rule: toolRule(id, rules), sheet: toolSheet(id, { font, places: captionPlacesOf(rules) }), ...form, ...message };
      }}
      onRun={(id) => {
        const hit = hits.find(one => one.id === id);
        if (hit) return hit.run();
        saveRecent(pushRecent(recent, id));
        if (!formOf(id)) onRun(id);
        else requestAnimationFrame(() => { if (editor && !editor.isDestroyed) editor.view.focus(); });
      }} onClose={onClose} />
  );
}
