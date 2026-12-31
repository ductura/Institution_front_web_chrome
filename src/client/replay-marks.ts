// The server's optional replay annotations (Institution_server 5e51ed5).
// They accompany, and never replace, the signed segment bytes.
import { matchesSchema, type Schema } from "./schema-check";

export type RestoreMark = { kind: "restore"; revision: number; restoredFromRevision: number };
export type ReplayResolution = { kind: "keep_local"; conflictBaseRevision: number };
/** R-132: when the server accepted the segment, a whole UTC minute, and whether that was later than a live connection sends it. */
export type ArrivalMark = { receivedAt: string; late: boolean };
/** The client said, when it sent the segment, that steps before it were not received. It names no cause and no count. */
export type StepsNotReceivedMark = { statedBy: "client" };
/** R-169: the offset of the device's clock from UTC when it recorded the segment, as the client stated it. No zone name, and it orders nothing. */
export type DeviceOffsetMark = { statedBy: "client"; utcOffsetMinutes: number };
export type SuggestionMark = {
  kind: "accepted_suggestion"; suggestionId: string; authorRole: "teacher"; beforeRevision: number;
  anchor: { nodeId: string; quote: string; prefix: string; suffix: string; startHint: number; endHint: number };
};

const closed = (properties: Record<string, Schema>): Schema =>
  ({ type: "object", properties, additionalProperties: false, required: Object.keys(properties) });
const byHash = (schema: Schema): Schema =>
  ({ type: "object", additionalProperties: false, patternProperties: { "^[0-9a-f]{64}$": schema } });
const positive = { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER };
const integer = { type: "integer", minimum: Number.MIN_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER };
const text = { type: "string" };
const resolutionSchema = byHash(closed({ kind: { const: "keep_local" }, conflictBaseRevision: { ...positive, minimum: 0 } }));

/** The same closed map at the HTTP boundary and when a caller builds a player directly. */
export function replayResolutions(value: unknown, count: number): Record<string, ReplayResolution> | null {
  if (!matchesSchema(resolutionSchema, value)) return null;
  const marks = value as Record<string, ReplayResolution>;
  return Object.keys(marks).length <= count ? marks : null;
}

export const replayMarkSchemas = {
  arrivals: byHash(closed({ receivedAt: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:00\\.000Z$" }, late: { type: "boolean" } })),
  stepsNotReceived: byHash(closed({ statedBy: { const: "client" } })),
  deviceOffsets: byHash(closed({ statedBy: { const: "client" }, utcOffsetMinutes: { type: "integer", minimum: -720, maximum: 840 } })),
  restores: byHash(closed({ kind: { const: "restore" }, revision: positive, restoredFromRevision: positive })),
  suggestions: byHash(closed({
    kind: { const: "accepted_suggestion" }, authorRole: { const: "teacher" },
    suggestionId: { type: "string", pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$" },
    beforeRevision: { ...positive, minimum: 0, maximum: Number.MAX_SAFE_INTEGER - 1 },
    anchor: closed({
      nodeId: text, quote: text, prefix: text, suffix: text, startHint: integer, endHint: integer,
    }),
  })),
};

export function replayMarks(page: Record<string, unknown>, count: number) {
  const restores = Object.hasOwn(page, "restores") ? page.restores : {};
  const suggestions = Object.hasOwn(page, "suggestions") ? page.suggestions : {};
  const arrivals = Object.hasOwn(page, "arrivals") ? page.arrivals : {};
  const stepsNotReceived = Object.hasOwn(page, "stepsNotReceived") ? page.stepsNotReceived : {};
  const deviceOffsets = Object.hasOwn(page, "deviceOffsets") ? page.deviceOffsets : {};
  if (!matchesSchema(replayMarkSchemas.deviceOffsets, deviceOffsets)) return null;
  if (!matchesSchema(replayMarkSchemas.arrivals, arrivals) || !matchesSchema(replayMarkSchemas.stepsNotReceived, stepsNotReceived)) return null;
  if (!matchesSchema(replayMarkSchemas.restores, restores) || !matchesSchema(replayMarkSchemas.suggestions, suggestions)) return null;
  const checked = {
    restores: restores as Record<string, RestoreMark>, suggestions: suggestions as Record<string, SuggestionMark>,
    arrivals: arrivals as Record<string, ArrivalMark>, stepsNotReceived: stepsNotReceived as Record<string, StepsNotReceivedMark>,
    deviceOffsets: deviceOffsets as Record<string, DeviceOffsetMark>,
  };
  const received = Object.values(checked.arrivals);
  if (received.length > count || received.some((mark) => Number.isNaN(Date.parse(mark.receivedAt)) || new Date(mark.receivedAt).toISOString() !== mark.receivedAt)) return null;
  const offsets = Object.values(checked.deviceOffsets);
  // The zones of the world keep to quarter hours; the server stores nothing else.
  if (offsets.length > count || offsets.some((mark) => mark.utcOffsetMinutes % 15 !== 0)) return null;
  if (Object.keys(checked.stepsNotReceived).length > count || Object.keys(checked.restores).length > count || Object.keys(checked.suggestions).length > count) return null;
  if (Object.values(checked.restores).some((mark) => mark.restoredFromRevision >= mark.revision)) return null;
  const suggestionIds = new Set<string>();
  for (const [hash, mark] of Object.entries(checked.suggestions)) {
    // The server binds one application once; its revision immediately follows beforeRevision.
    if (suggestionIds.has(mark.suggestionId)) return null;
    suggestionIds.add(mark.suggestionId);
    const restored = checked.restores[hash];
    if (restored !== undefined && restored.revision !== mark.beforeRevision + 1) return null;
  }
  return checked;
}
