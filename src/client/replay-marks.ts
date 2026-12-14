// The server's optional replay annotations (Institution_server 5e51ed5).
// They accompany, and never replace, the signed segment bytes.
import { matchesSchema, type Schema } from "./schema-check";

export type RestoreMark = { kind: "restore"; revision: number; restoredFromRevision: number };
export type SuggestionMark = {
  kind: "accepted_suggestion"; suggestionId: string; authorRole: "teacher"; beforeRevision: number;
  anchor: { nodeId: string; quote: string; prefix: string; suffix: string; startHint: number; endHint: number };
};

const closed = (properties: Record<string, Schema>): Schema =>
  ({ type: "object", properties, additionalProperties: false, required: Object.keys(properties) });
const byHash = (schema: Schema): Schema =>
  ({ type: "object", additionalProperties: false, patternProperties: { "^[0-9a-f]{64}$": schema } });
const positive = { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
const text = { type: "string" };

export const replayMarkSchemas = {
  restores: byHash(closed({ kind: { const: "restore" }, revision: positive, restoredFromRevision: positive })),
  suggestions: byHash(closed({
    kind: { const: "accepted_suggestion" }, authorRole: { const: "teacher" },
    suggestionId: { type: "string", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" },
    beforeRevision: { ...positive, minimum: 0 },
    anchor: closed({
      nodeId: text, quote: text, prefix: text, suffix: text, startHint: { type: "integer" }, endHint: { type: "integer" },
    }),
  })),
};

export function replayMarks(page: Record<string, unknown>, count: number) {
  const restores = Object.hasOwn(page, "restores") ? page.restores : {};
  const suggestions = Object.hasOwn(page, "suggestions") ? page.suggestions : {};
  if (!matchesSchema(replayMarkSchemas.restores, restores) || !matchesSchema(replayMarkSchemas.suggestions, suggestions)) return null;
  const checked = { restores: restores as Record<string, RestoreMark>, suggestions: suggestions as Record<string, SuggestionMark> };
  if (Object.keys(checked.restores).length > count || Object.keys(checked.suggestions).length > count) return null;
  if (Object.values(checked.restores).some((mark) => mark.restoredFromRevision >= mark.revision)) return null;
  return checked;
}
