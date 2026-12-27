// ED-POB-133: a student's own phrases, scoped like other personal notes on this device.
import type { Mark } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { deviceOwner } from "@/client/device-forget";
import { asAppChange } from "@/components/editor/origin/origin-tracker";
import { storageKey, writeJson } from "../left/left-model";
import { storage } from "../left/use-left";
import { ownPhraseFrom } from "./phrases";

export type Expansion = { shortcut: string; phrase: string };
export const expansionKey = new PluginKey<string>("phraseExpansion");
const key = (scope: string) => storageKey("phrase-expansions", scope);
export const validShortcut = (value: string) => /^[\p{L}\p{N}]{1,32}$/u.test(value);

function rawExpansions(scope: string): string | null {
  try { return scope && deviceOwner() === scope ? storage()?.getItem(key(scope)) ?? null : null; }
  catch { return null; }
}

function parse(value: string | null): Map<string, string> {
  const pairs = new Map<string, string>();
  let raw: unknown;
  try { raw = value && JSON.parse(value); } catch { return pairs; }
  if (Array.isArray(raw)) for (const item of raw) {
    if (typeof item?.shortcut !== "string" || !validShortcut(item.shortcut) || typeof item.phrase !== "string") continue;
    const phrase = ownPhraseFrom(item.phrase);
    if (phrase) pairs.set(item.shortcut, phrase);
  }
  return pairs;
}

export const readExpansions = (scope: string): Expansion[] =>
  Array.from(parse(rawExpansions(scope)), ([shortcut, phrase]) => ({ shortcut, phrase }));

export const saveExpansions = (scope: string, rows: Expansion[]) =>
  !!scope && deviceOwner() === scope && writeJson(storage(), key(scope), rows);

export function expansionPlugin(scope: string) {
  // Cache only for this editor. A same-page edit, another tab or an account change
  // invalidates the list even before a storage event reaches this window.
  let saved: string | null = null;
  let pairs = new Map<string, string>();
  return new Plugin<string>({
    key: expansionKey,
    state: { init: () => scope, apply: (_, owner) => owner },
    props: { handleDOMEvents: {
      beforeinput(view, event) {
        // A space typed on the sheet only. Composition, paste, drop and system replacements stay native.
        if (!event.isTrusted || !event.cancelable || event.defaultPrevented || event.isComposing || view.composing ||
            event.inputType !== "insertText" || event.data !== " " || !view.editable || event.target !== view.dom) return false;
        const { selection, storedMarks } = view.state;
        if (!(selection instanceof TextSelection) || !selection.empty) return false;
        const { $from, from } = selection;
        if (!$from.parent.isTextblock || $from.parent.type.spec.code || !$from.nodeBefore?.isText) return false;
        const raw = rawExpansions(scope);
        if (saved !== raw) { pairs = parse(raw); saved = raw; }
        if (!pairs.size) return false;
        const block = $from.parent, at = $from.parentOffset;
        if (/^[\p{L}\p{M}\p{N}_]/u.test($from.nodeAfter?.text ?? "")) return false;
        const start = Math.max(0, at - 65);
        const before = block.textBetween(start, at, "", "\uFFFC");
        const shortcut = /(?:^|\s)([\p{L}\p{N}]{1,32})$/u.exec(before)?.[1];
        if (!shortcut) return false;
        const phrase = pairs.get(shortcut);
        if (!phrase) return false;
        const begin = from - shortcut.length;
        const skip = (marks: readonly Mark[]) =>
          marks.some((m) => m.type.spec.code || m.type.name === "link");
        let protectedText = skip(storedMarks ?? $from.marks());
        view.state.doc.nodesBetween(begin, from, (node) => { if (node.isText && skip(node.marks)) protectedText = true; });
        if (protectedText) return false;
        // Match the origin of a personal phrase inserted through the dialog. Never parse markup from storage.
        const tr = closeHistory(view.state.tr).insertText(phrase + " ", begin, from);
        view.dispatch(asAppChange(tr.scrollIntoView(), "unknown_input"));
        // A filter can refuse the replacement. Leave the original space to the
        // browser and the normal typing record unless the document changed.
        if (view.state.doc === tr.before) return false;
        event.preventDefault();
        // Later typing must not join the expansion in the undo stack.
        view.dispatch(closeHistory(view.state.tr));
        return true;
      },
    } },
  });
}
