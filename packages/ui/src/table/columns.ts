import { useEffect, useState } from "react";
import { browserStorage } from "../theme/display";

/** Save only static schema keys. Search text, labels and row values stay out of storage. */
export function useHiddenColumns(scope?: string) {
  const key = scope ? "ductura.table.columns.v1." + scope : "";
  const [choice, setChoice] = useState<{ key: string; hidden: string[] }>({ key: "", hidden: [] });
  useEffect(() => {
    if (!key) return;
    function load() {
      let hidden: string[] = [];
      try {
        const ids: unknown = JSON.parse(browserStorage()?.getItem(key) ?? "[]");
        if (Array.isArray(ids)) hidden = ids.filter(id => typeof id === "string");
      } catch { /* Missing or disabled storage leaves all columns visible. */ }
      setChoice({ key, hidden });
    }
    load();
    // Several assignment tables can share a column picker in one view.
    window.addEventListener(key, load);
    return () => window.removeEventListener(key, load);
  }, [key]);

  return {
    hidden: choice.key === key ? choice.hidden : [],
    save(hidden: string[]) {
      setChoice({ key, hidden });
      try {
        const storage = browserStorage();
        if (!key || !storage) return;
        if (hidden.length) storage.setItem(key, JSON.stringify(hidden));
        else storage.removeItem(key);
        window.dispatchEvent(new Event(key));
      } catch { /* Keep the choice in this table even if storage is disabled. */ }
    },
  };
}
