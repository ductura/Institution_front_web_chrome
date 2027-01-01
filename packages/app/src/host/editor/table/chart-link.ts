// ED-POB-67: v5 §2.7 binds a chart to a block and to the exact data used by the renderer.
import { CHART_KINDS, isCrossReferenceTarget, type ChartSource } from "../../../../../editor-core/src/document/document/schema";
import { sha256WebCrypto } from "../../../../../editor-core/src/document/forensics/crypto";
import { canonicalizeJcs } from "../../../../../editor-core/src/document/forensics/jcs";

export function linkedTableId(link: unknown): string | null {
  if (!link || typeof link !== "object") return null;
  const { tableId, kind, tableSha256 } = link as Partial<ChartSource>;
  return isCrossReferenceTarget(tableId) && (CHART_KINDS as readonly unknown[]).includes(kind) &&
    typeof tableSha256 === "string" && /^[0-9a-f]{64}$/u.test(tableSha256) ? tableId : null;
}

export async function chartLink(
  kind: ChartSource["kind"], tableId: string, header: boolean, rows: readonly (readonly string[])[],
): Promise<ChartSource> {
  if (!isCrossReferenceTarget(tableId)) throw new Error("Invalid chart table id");
  const tableSha256 = await sha256WebCrypto(canonicalizeJcs({ header, rows }));
  return { kind, tableId, tableSha256 };
}
