// GR-174: before the deadline, the parts and the literature the task's rules ask for, read from the open text.
// Warnings only: handing in is never stopped by them (PRODUCT §5 t.11).
import type { Node } from "@tiptap/pm/model";
import { readFormatRules, type RulesRead } from "../../../../packages/app/src/host/editor/format-check/format-rules-port";
import { coreRulesOf, snapshotReport } from "../../../../packages/app/src/host/editor/rules/requirements-check/model";
import { referencesHeading } from "../../../../packages/app/src/host/editor/lekta-core/references-heading";
import { documentSources } from "../sources/proofs/proof-sources";
import { rehearsalMessagesHr as t } from "./messages.hr";

export type CompletenessRow = { key: "parts" | "literature"; title: string; detail: string; mark: "ok" | "info" | "missing" };
export type CompletenessCheck = (doc: Node) => CompletenessRow[];

/** Whether a list of literature typed by hand has at least one entry: a heading alone is not a list. */
function typedEntry(doc: Node): boolean {
  const blocks: { kind: string; text: string; level: number }[] = [];
  doc.forEach((node) => blocks.push({ kind: node.type.name, text: node.textContent, level: Number(node.attrs.level ?? 1) }));
  const at = referencesHeading(blocks);
  if (at < 0) return false;
  // The list ends at the next heading of its own level or above; a subheading ("Knjige") is inside it.
  const next = blocks.findIndex((b, i) => i > at && b.kind === "heading" && b.level <= blocks[at]!.level);
  return blocks.slice(at + 1, next < 0 ? undefined : next).some((b) => b.kind !== "heading" && b.text.trim() !== "");
}

export function completenessOf(read: RulesRead, doc: Node): CompletenessRow[] {
  const rules = coreRulesOf(read);
  // Without rules the literature can still be looked for; the parts cannot, and the row says so.
  const { findings } = snapshotReport(doc, rules ?? { wordMin: null, wordMax: null, requiredSections: [] });
  const missing = findings.find((f) => f.id === "sections-missing");
  const parts: Omit<CompletenessRow, "key" | "title"> = rules === null ? { detail: t.partsUnknown, mark: "info" }
    : missing ? { detail: t.partsMissing.replace("{names}", String(missing.values.names)), mark: "missing" }
    : rules.requiredSections.length === 0 ? { detail: t.partsNone, mark: "ok" }
    : { detail: t.partsAll, mark: "ok" };

  const min = read.kind === "ready" ? read.rules.minSources : 0;
  // A list typed by hand is literature too, but its entries are not counted.
  const count = documentSources({ attrs: doc.attrs as Record<string, unknown> }).length;
  const literature: Omit<CompletenessRow, "key" | "title"> = count === 0 && !typedEntry(doc) ? { detail: t.literatureNone, mark: "missing" }
    : min > 0 && count < min && count > 0 ? { detail: t.literatureFew.replace("{min}", String(min)).replace("{count}", String(count)), mark: "missing" }
    : min > 0 && count === 0 ? { detail: t.literatureUncounted.replace("{min}", String(min)), mark: "info" }
    : { detail: t.literatureThere, mark: "ok" };

  return [{ key: "parts", title: t.partsRequired, ...parts }, { key: "literature", title: t.literature, ...literature }];
}

/** Reads the task's rules once; the returned check follows the text. */
export async function loadCompleteness(assignmentId: string): Promise<CompletenessCheck> {
  const read = await readFormatRules(assignmentId);
  return (doc) => completenessOf(read, doc);
}
