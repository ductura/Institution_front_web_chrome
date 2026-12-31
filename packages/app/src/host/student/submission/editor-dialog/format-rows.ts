// 5-M20: the faculty's form rules as rows of the editor's submission window, in the words of the form check itself.
// Only advice (PRODUCT §5 rule 11): a deviation is a warning, a read that failed is said so, and neither is a stop.
// The length has its own row there ("Opseg"), so the check's word count is left out here.
import type { FormatRead } from "../../../editor/format-check/FormatCheck";
import { formatCheckText as t } from "../../../editor/format-check/messages.hr";
import { linesOf } from "../../../editor/format-check/panel-model";
import type { CheckRow } from "./model";

export type FormatRows = { readonly warns: readonly CheckRow[]; readonly rest: readonly CheckRow[] };

const one = (severity: "ok" | "info", detail: string, go: CheckRow["go"] = { kind: "facts" }): FormatRows =>
  ({ warns: [], rest: [{ id: "format", severity, title: t.title, detail, go }] });

/** `null` while there is no work to check: the window already says why, so there is no row. */
export function formatRows(read: FormatRead | null): FormatRows {
  if (read === null) return { warns: [], rest: [] };
  if (read.kind === "loading") return one("info", t.loading);
  if (read.kind === "noText") return one("info", t.noText);
  if (read.kind === "unavailable") return one("info", t.unavailable, { kind: "reload" });
  const items = read.result.items.filter((item) => item.id !== "words");
  const lines = linesOf({ ...read.result, items });
  const statusOf = new Map(items.map((item) => [item.id, item.status]));
  const deviating = lines.filter((line) => statusOf.get(line.id) === "deviation");
  if (deviating.length > 0) {
    return { rest: [], warns: deviating.map((line) => (
      { id: `format-${line.id}`, severity: "warn", title: line.label, detail: line.detail, go: { kind: "facts" } })) };
  }
  if (items.some((item) => item.status === "ok")) return one("ok", t.allOk);
  // Nothing here could be compared with the text: the style is named, never called "in order".
  return one("info", lines.find((line) => line.id === "citations")?.detail ?? t.noRules);
}
