// "Pragovi po vrsti podrijetla" (PIL-P1-PRAGOVI-ADMIN; P-1 rule 12; SRV-1111). Server operations, from the
// contract extract (src/client/migration-contracts.generated.json):
//   institution.origin-thresholds-second.get                -> 200 { thresholds: [{ origin, thresholdPercent, strictness }] }
//   institution.origin-threshold-second.put     { origin }  { thresholdPercent, strictness } -> 200 { changed }
//   institution.origin-threshold-second.delete  { origin }  -> 204 (the kind has no threshold)
// The second edition names a seventh kind, `unknown_input`; both editions read and write the same rows (D-298).
// There are no default thresholds: a kind the server does not list has none. Only the institution
// administrator may read or change them; the server answers 403 to anyone else.
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import { MARK_KINDS, ORIGIN_KINDS, type MarkKind } from "../../teacher/provenance/origin";
import type { ApiCall } from "../../shared/api-call";

/** Every kind that may hold a threshold: the six origins and `unknown_input`. */
export const THRESHOLD_KINDS = MARK_KINDS;
export type ThresholdKind = MarkKind;

/**
 * The kinds the administrator is offered: the six origins always, `unknown_input` only while it holds a threshold.
 * The work's summary still counts that text as `pasted_unknown`, so a new threshold for it would change nothing.
 */
export const offeredKinds = (rows: readonly OriginThreshold[]): readonly ThresholdKind[] =>
  THRESHOLD_KINDS.filter((kind) => (ORIGIN_KINDS as readonly string[]).includes(kind) || rows.some((row) => row.origin === kind));

export const STRICTNESS = ["hard", "soft"] as const;
export type Strictness = (typeof STRICTNESS)[number];
const isStrictness = (value: string): value is Strictness => (STRICTNESS as readonly string[]).includes(value);

export type OriginThreshold = { readonly origin: ThresholdKind; readonly thresholdPercent: number; readonly strictness: Strictness };

export type ThresholdOperation = "institution.origin-thresholds-second.get" | "institution.origin-threshold-second.put" | "institution.origin-threshold-second.delete";
/** The generated client narrowed to these three operations (ARH-G2): createApi() is one as it is. */
export type ThresholdCall = ApiCall<ThresholdOperation>;

/** Why the thresholds could not be read; the page names each with its own text, never a raw server code. */
export type ReadRefusal = "signedOut" | "denied" | "unavailable";
/**
 * Why a write is not shown as done. "signedOut", "denied" and "invalid" are the server's own refusals (401, 403,
 * 422), so nothing changed; "notSent" never left the browser; "unconfirmed" is anything else (5xx, a dropped
 * connection, an answer outside the contract): the server may or may not have written it, so the page says neither.
 */
export type WriteRefusal = "signedOut" | "denied" | "invalid" | "notSent" | "unconfirmed";
export type ThresholdsRead = { readonly kind: "ready"; readonly thresholds: readonly OriginThreshold[] } | { readonly kind: ReadRefusal };
export type ThresholdWrite = { readonly kind: "saved" } | { readonly kind: WriteRefusal };

const KIND: Schema = { anyOf: THRESHOLD_KINDS.map((value): Schema => ({ const: value })) };
const STRICT: Schema = { anyOf: STRICTNESS.map((value): Schema => ({ const: value })) };
const READ_SCHEMA: Schema = {
  type: "object",
  additionalProperties: false,
  required: ["thresholds"],
  properties: {
    thresholds: {
      type: "array",
      maxItems: THRESHOLD_KINDS.length,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["origin", "thresholdPercent", "strictness"],
        // "number" as the extract's GET answer says (the PUT body is "integer"): a stored value is shown as it is.
        properties: { origin: KIND, thresholdPercent: { type: "number", minimum: 0, maximum: 100 }, strictness: STRICT },
      },
    },
  },
};

/**
 * The percent as the administrator typed it, or null: a whole number from 0 to 100, digits only
 * (no sign, decimal point, exponent or "%"). A value that is not one is never sent.
 */
export function parsePercent(typed: string): number | null {
  const text = typed.trim();
  if (!/^\d{1,3}$/.test(text)) return null;
  const value = Number(text);
  return value <= 100 ? value : null;
}

const readRefusal = (status: number): ReadRefusal => status === 401 ? "signedOut" : status === 403 ? "denied" : "unavailable";

const writeRefusal = ({ status, code }: { status: number; code: string }): WriteRefusal =>
  status === 401 ? "signedOut"
    : status === 403 ? "denied"
      : status === 422 ? "invalid"
        : status === 0 && code === "client_rejected" ? "notSent" : "unconfirmed";

/** The thresholds the faculty wrote, in the order of THRESHOLD_KINDS; an answer outside the contract is unusable as a whole. */
export async function readThresholds(call: ThresholdCall): Promise<ThresholdsRead> {
  try {
    const result = await call("institution.origin-thresholds-second.get", { params: undefined, query: {}, body: undefined });
    if (!result.ok) return { kind: readRefusal(result.status) };
    if (result.status !== 200 || !matchesSchema(READ_SCHEMA, result.body)) return { kind: "unavailable" };
    const rows = (result.body as { thresholds: OriginThreshold[] }).thresholds;
    if (new Set(rows.map((row) => row.origin)).size !== rows.length) return { kind: "unavailable" };
    const order = (row: OriginThreshold) => THRESHOLD_KINDS.indexOf(row.origin);
    return { kind: "ready", thresholds: [...rows].sort((a, b) => order(a) - order(b)) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Sets the threshold of one kind. An invalid percent or strictness is refused here, before anything is sent. */
export async function putThreshold(call: ThresholdCall, origin: ThresholdKind, typedPercent: string, strictness: string): Promise<ThresholdWrite> {
  const thresholdPercent = parsePercent(typedPercent);
  if (thresholdPercent === null || !isStrictness(strictness) || !THRESHOLD_KINDS.includes(origin)) return { kind: "notSent" };
  try {
    const result = await call("institution.origin-threshold-second.put", { params: { origin }, query: undefined, body: { thresholdPercent, strictness } });
    if (!result.ok) return { kind: writeRefusal(result) };
    return result.status === 200 ? { kind: "saved" } : { kind: "unconfirmed" };
  } catch {
    return { kind: "unconfirmed" };
  }
}

/** Removes the threshold of one kind: the kind is "bez praga" again. */
export async function deleteThreshold(call: ThresholdCall, origin: ThresholdKind): Promise<ThresholdWrite> {
  if (!THRESHOLD_KINDS.includes(origin)) return { kind: "notSent" };
  try {
    const result = await call("institution.origin-threshold-second.delete", { params: { origin }, query: undefined, body: undefined });
    if (!result.ok) return { kind: writeRefusal(result) };
    return result.status === 204 ? { kind: "saved" } : { kind: "unconfirmed" };
  } catch {
    return { kind: "unconfirmed" };
  }
}
