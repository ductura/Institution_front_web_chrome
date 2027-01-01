import { useEffect, useRef, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { Find } from "../look/Look";
import { TASKS_KEY_PREFIX } from "./desk-extras";

// The setting is local to the signed-in person. No entry means no permission to remember searches.
const key = (who: string) => TASKS_KEY_PREFIX + "recent:" + who;
const changes = new EventTarget();
function listen(update: () => void) {
  window.addEventListener("storage", update);
  changes.addEventListener("change", update);
  return () => {
    window.removeEventListener("storage", update);
    changes.removeEventListener("change", update);
  };
}
function snapshot(who: string | null) {
  try { return who && who === pagePerson() ? localStorage.getItem(key(who)) : null; }
  catch { return null; }
}
function entries(raw: string | null): string[] | null {
  if (raw === null) return null;
  try {
    const terms: unknown = JSON.parse(raw);
    return Array.isArray(terms) && terms.length <= 5 && terms.every(term =>
      typeof term === "string" && term.length > 0 && term.length <= 256) ? terms : null;
  } catch { return null; }
}
function write(who: string, terms: string[] | null) {
  if (pagePerson() !== who) return false;
  try {
    if (terms === null) localStorage.removeItem(key(who));
    else localStorage.setItem(key(who), JSON.stringify(terms));
    changes.dispatchEvent(new Event("change"));
    return true;
  } catch { return false; }
}
export const historyEnabled = (who: string | null) => entries(snapshot(who)) !== null;
export const setHistoryEnabled = (who: string, enabled: boolean) =>
  write(who, enabled ? entries(snapshot(who)) ?? [] : null);

/** Ctrl or Cmd with K goes to the field of this page; the search of the whole app keeps the keys everywhere else. */
function usePageSearch(on: boolean) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const field = input.current;
    if (!on || !field) return;
    const keys = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.repeat || event.isComposing) return;
      if (document.querySelector("dialog[open],html[data-appearance-open]")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      field.focus();
      field.select();
    };
    field.setAttribute("aria-keyshortcuts", "Control+K Meta+K");
    field.title = `Pretraži naslov, kolegij, vrstu rada ili nastavnika (${/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘" : "Ctrl"} + K)`;
    window.addEventListener("keydown", keys, true);
    return () => window.removeEventListener("keydown", keys, true);
  }, [on]);
  return input;
}

export function TaskSearch({ shortcut = false, ...props }: { value: string; onChange: (value: string) => void; label: string; shortcut?: boolean }) {
  const input = usePageSearch(shortcut);
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  const raw = useSyncExternalStore(listen, () => snapshot(who), () => null);
  const terms = entries(raw);
  function commit(value: string) {
    const text = value.trim();
    if (!who || !text || text.length > 256) return;
    const latest = entries(snapshot(who));
    if (latest) write(who, [text, ...latest.filter(item => item !== text)].slice(0, 5));
  }
  return <Find {...props} inputRef={input} recent={terms ? { terms, commit } : undefined} />;
}
