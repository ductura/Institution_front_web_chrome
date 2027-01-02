import { useEffect, useState } from "react";
import { createApi } from "@/client/api";

const none: readonly string[] = [];

/** Read once per editable menu. Do not retain an institution's catalogue across sessions or work changes. */
export function useCitationChoices(scope: string | null): readonly string[] {
  const [loaded, setLoaded] = useState<{ scope: string; values: readonly string[] } | null>(null);
  useEffect(() => {
    setLoaded(null);
    if (scope === null) return;
    let live = true;
    void createApi()("settings.catalogue.get", { params: undefined, query: undefined, body: undefined }).then((reply) => {
      if (!live || !reply.ok) return;
      const rows = reply.body.keys.filter((row) => row.key === "citation.style");
      const row = rows.length === 1 ? rows[0] : undefined;
      if (row?.kind === "enum" && row.levels.includes("institution") && row.values) setLoaded({ scope, values: row.values });
    }).catch(() => { /* An unavailable catalogue leaves only the original choices writable. */ });
    return () => { live = false; };
  }, [scope]);
  return loaded !== null && loaded.scope === scope ? loaded.values : none;
}
