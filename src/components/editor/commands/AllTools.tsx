"use client";

import { useEffect, useMemo, useState } from "react";
import { PickWindow, type PickDetail, type PickItem } from "@ductura/ui";
import type { Editor } from "@tiptap/react";

import { captionPlacesOf } from "../../../../packages/app/src/host/editor/page-format/caption-places";
import { pushRecent, readRecent, saveRecent, toolSections, type ToolCommand } from "./all-tools-logic";
import { commandGlyph } from "./command-glyphs";
import { editorCommandsHr } from "./messages.hr";
import { currentShortcutSettings } from "./shortcut-settings";
import { onMac } from "./shortcuts";
import { footnoteText } from "../footnotes/footnote-text";
import { toolAbout } from "./tool-about";
import { FIRST_SIZE, NoteField, sizeText, TableGrid, toolFormsOf, type TableSize } from "./tool-forms";
import { toolKey } from "./tool-key";
import { toolLine } from "./tool-line";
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
export function AllToolsDialog({ open, editor = null, commands, onRun, onClose }: Props) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<ToolTab>(ALL_TOOLS);
  const [recent, setRecent] = useState<string[]>([]);
  const [size, setSize] = useState<TableSize>(FIRST_SIZE);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!open) return;
    setQuery("");
    setTab(ALL_TOOLS);
    setRecent(readRecent());
    setSize(FIRST_SIZE);
    setNote("");
  }, [open]);

  // The sample's own names where the command is the sample's; ours keep their label (tool-names.ts).
  const named = useMemo(() => {
    const now = currentShortcutSettings();
    return withToolNames(commands).map((command) => ({ command, ...toolLine(command, now, onMac()) }))
      .map(({ command, line, about }) => ({ ...command, keys: command.disabled ? undefined : line, note: command.searchOnly ? about : command.disabled ? line : undefined, said: about }));
  }, [commands]);
  const sections = useMemo(() => toolSections(named, { query, tab, recent, recentTitle: t.recent, bestTitle: t.best }) as { title: string; items: typeof named }[], [named, query, tab, recent]);
  // A page without a submission (a skica) has no word of it: the tab there is only the way out of the app. A tab without tools is not shown.
  const handsIn = named.some((command) => toolKey(command.id) === "sample:submit");
  const tabs = TOOL_TABS.filter((one) => one.id === ALL_TOOLS || named.some((command) => !command.searchOnly && TOOL_SHELVES[placeOf(command.id, command.group).at]?.tab === one.id))
    .map((one) => (one.id === "predaj" && !handsIn ? { ...one, label: t.exportTab } : one));
  const listed = sections.flatMap((section) => section.items);
  const rules = open ? toolRulesOf(editor) : null;
  const forms = open ? toolFormsOf(editor) : {};
  const noteFits = useMemo(() => open && (toolFormsOf(editor).footnote?.fits() ?? false), [open, editor]);
  const noteText = footnoteText(note);
  /** The entry of a tool in the window; none where the page does not offer it or the tool is grey. */
  const formOf = (id: string): Pick<PickDetail, "form" | "aside" | "wanting" | "about"> | null => {
    if (named.find((command) => command.id === id)?.disabled) return null;
    const key = toolKey(id);
    if (key === "table" && forms.insertTable) return { form: <TableGrid size={size} onSize={setSize} />, aside: sizeText(size), about: undefined };
    if (key === "footnote" && noteFits) return { form: <NoteField text={note} invalid={noteText === null} onText={setNote} />, aside: t.noteAt, about: undefined, wanting: !noteText };
    return null;
  };
  /** Runs after the window has closed and given the focus back, as the tools do. */
  const insert = (id: string): boolean => {
    if (!formOf(id)) return false;
    setTimeout(() => { if (toolKey(id) === "table") forms.insertTable?.(size.rows, size.columns); else if (noteText) forms.footnote?.insert(noteText); }, 0);
    return true;
  };
  const font = useMemo(() => (open ? paperFont(editor, rules) : undefined), [open, editor, rules]);

  return (
    <PickWindow open={open} title={t.title} labels={LABELS} query={query} onQuery={setQuery} tabs={tabs} tab={tab} onTab={(id) => setTab(id as ToolTab)}
      sections={sections.map(({ title, items }) => ({ title: !handsIn && title === "Predaj" ? t.exportTab : title, items: items.map(({ id, label, keys, note, disabled }): PickItem => ({ id, label, keys, note, disabled, icon: <Glyph id={id} /> })) }))}
      first={(listed.find((command) => !command.disabled) ?? listed[0])?.id}
      detail={(id) => {
        const [about, action] = toolAbout({ id }, named.find((command) => command.id === id)?.said);
        return { about, action, rule: toolRule(id, rules), sheet: toolSheet(id, { font, places: captionPlacesOf(rules) }), ...formOf(id) };
      }}
      onRun={(id) => { saveRecent(pushRecent(recent, id)); if (!insert(id)) onRun(id); }} onClose={onClose} />
  );
}
