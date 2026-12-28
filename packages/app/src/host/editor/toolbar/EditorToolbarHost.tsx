"use client";

// WEB-1601: mounts the @ductura/ui toolbar, outline and progress in the editor
// shell from the model of toolbar-model.ts. The shell supplies the editor's
// state and commands; nothing here reads or writes the document.
// WEB-2131: with `behaviour` the toolbar gets tool tips, the look of the buttons, Više, customising and the
// context button (ToolbarBehaviour.tsx); without it the plain toolbar of WEB-1601 is drawn.
import { useSyncExternalStore, type ReactNode } from "react";
import { EditorOutline, EditorProgress, EditorToolbar, type EditorToolbarAction, type ProgressBlock, type WordRange } from "@ductura/ui";

import { editorShortcutUsesMac } from "../../shared/platform/shortcut-platform";
import { useShortcutPlatform } from "../../shared/platform/use-shortcut-platform";
import type { ContextAction, CursorPlace } from "./context-button";
import { ToolbarWithBehaviour } from "./ToolbarBehaviour";
import { currentHeadingId, outlineEntries, progressWords, styleButtonVisual, toolbarGroups, type HeadingInput, type ToolbarCommands, type ToolbarState } from "./toolbar-model";
import type { ToolbarPrefs } from "./toolbar-prefs";
import { toolbarGlyph } from "./ToolbarGlyph";
import { toolbarBehaviourHr } from "./messages.hr";

const PHONE_QUERY = "(max-width: 640px)";
const phoneSubscribe = (notify: () => void) => { const q = window.matchMedia?.(PHONE_QUERY); q?.addEventListener("change", notify); return () => q?.removeEventListener("change", notify); };
const phoneNow = () => window.matchMedia?.(PHONE_QUERY).matches ?? false;
const phoneServer = () => false;

export type ToolbarBehaviourInput = {
  /** ED-POB-14: what the next undo takes back; the general sentence of the tool when absent. */
  undoText?: string;
  prefs: ToolbarPrefs;
  onPrefs: (next: ToolbarPrefs) => void;
  collapsed?: readonly string[];
  /** ED-30: the toolbar folds by width itself. */
  fit?: boolean;
  place?: CursorPlace;
  intro?: "write" | "review" | "locked";
  onContextAction?: (id: ContextAction) => void;
  /** ED-31: context actions the shell's editor cannot run yet. */
  hideContext?: readonly ContextAction[];
  overflowTools?: ReactNode;
  phoneMore?: { id: string; label: string; readOnly?: boolean }[];
  onPhoneMore?: (id: string) => void;
  /** STUD-3: Komentar, the marker, the counters and Pronađi always sit in Više. */
  foldAlways?: boolean;
};

export function EditorToolbarHost({ state, commands, behaviour, label, labels, marker, omit }: {
  state: ToolbarState; commands: ToolbarCommands; behaviour?: ToolbarBehaviourInput;
  /** The bar's own accessible name the shell keeps from the toolbar it replaces (PIL-K-TRAKA). */
  label?: string;
  /** Accessible names the shell keeps from the toolbar it replaces (PIL-K-TRAKA), by action id. */
  labels?: Readonly<Record<string, string>>;
  marker?: EditorToolbarAction;
  /** Action ids the shell's editor cannot do (e.g. the numbered list the V2 schema lacks). */
  omit?: readonly string[];
}) {
  const phone = useSyncExternalStore(phoneSubscribe, phoneNow, phoneServer);
  const shortcutPlatform = useShortcutPlatform();
  const groups = toolbarGroups(state, commands, editorShortcutUsesMac(shortcutPlatform))
    .map((g) => ({
      ...g,
      actions: (g.id === "text" && marker ? [...g.actions, marker] : g.actions)
        .filter((a) => !omit?.includes(a.id)).map((a) => {
          // ED-OGL-12: the style button names the current style with the shell's kept names ("Tekst", "Poglavlje").
          if (g.id === "block") {
            const name = (state.block && labels?.[state.block]) || a.label;
            return { ...a, label: name, visual: styleButtonVisual(name) };
          }
          return { ...a, label: labels?.[a.id] ?? a.label, visual: marker ? toolbarGlyph(a.id) : a.visual };
        }),
      choice: g.choice && { ...g.choice, options: g.choice.options.map((o) => (labels?.[o.value] ? { ...o, label: labels[o.value]! } : o)).map((o) => (phone && g.id === "block" && o.value === "paragraph" ? { ...o, label: toolbarBehaviourHr.blockTextPhone } : o)) },
    }))
    .filter((g) => g.actions.length > 0 || g.choice);
  if (!behaviour) return <EditorToolbar groups={groups} label={label} />;
  return <ToolbarWithBehaviour groups={groups} editable={state.editable} label={label} {...behaviour} shortcutPlatform={shortcutPlatform} />;
}

export function EditorOutlineHost({ headings, positions, cursor, onGo }: {
  headings: readonly HeadingInput[];
  positions: readonly { id: string; pos: number }[];
  cursor: number;
  onGo: (id: string) => void;
}) {
  return <EditorOutline entries={outlineEntries(headings)} currentId={currentHeadingId(positions, cursor)} onSelect={onGo} />;
}

export function EditorProgressHost({ blocks, range }: { blocks: readonly ProgressBlock[]; range: WordRange | null }) {
  return <EditorProgress words={progressWords(blocks)} range={range} />;
}
