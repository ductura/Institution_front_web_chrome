// ED-82: what the hints read from the browser: the hint kinds on in "Što Ductura podcrtava dok pišete"
// and the transitions the student accepted with "U redu je", kept per person and work.
import { readWorkHelp, type HelpChange, type HelpSettings } from "../../../../../../src/components/editor/help/preferences.ts";
import { HINT_KINDS, type HintKind } from "./hints-model";

export const transOkKey = (scope: string, workId: string) => `ductura.editor.hints-ok:${scope}:${workId}`;

export function readTransOk(store: Pick<Storage, "getItem"> | null, key: string): Set<string> {
  try {
    const value: unknown = JSON.parse(store?.getItem(key) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((x): x is string => typeof x === "string").slice(0, 500) : []);
  } catch { return new Set(); }
}

export function enabledHints(settings: HelpSettings): Set<HintKind> {
  const on = new Set(HINT_KINDS.filter((kind) => (settings.enabled as readonly string[]).includes(kind)));
  // EF-269: notes about the form of a sign come with any writing hint; "only comments" hides them too.
  return on.size > 0 ? on.add("typo") : on;
}

/** A same-tab change belongs to its sheet. Global changes must still respect a saved override. */
export function hintsForWork(store: Pick<Storage, "getItem"> | null, key: string | null, change?: HelpChange) {
  if (change?.workKey && change.workKey !== key) return null;
  const settings = change && (change.workKey ?? null) === key
    ? change : readWorkHelp(name => store?.getItem(name) ?? null, key);
  return enabledHints(settings);
}
