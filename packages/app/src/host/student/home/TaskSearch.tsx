import { useSyncExternalStore } from "react";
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

export function TaskSearch(props: { value: string; onChange: (value: string) => void; label: string }) {
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  const raw = useSyncExternalStore(listen, () => snapshot(who), () => null);
  const terms = entries(raw);
  function commit(value: string) {
    const text = value.trim();
    if (!who || !text || text.length > 256) return;
    const latest = entries(snapshot(who));
    if (latest) write(who, [text, ...latest.filter(item => item !== text)].slice(0, 5));
  }
  return <Find {...props} recent={terms ? { terms, commit } : undefined} />;
}
