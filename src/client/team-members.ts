// GR-23-SRV (Institution_server #2273): on a submission of a team's shared document the student's own history also
// names the team's members. The excerpt does not have `teamMembers` yet and its objects are closed, so without this the
// whole history would be refused. Optional, null or the server's list; every other field stays closed. Remove when the
// excerpt includes it.
import type { Schema } from "./schema-check";

const NAME: Schema = {
  anyOf: [{
    type: "string",
    pattern: "^(?!\\s)(?:[\\uD800-\\uDBFF][\\uDC00-\\uDFFF]|[^\\u0000-\\u001f\\u007f-\\u009f\\uD800-\\uDFFF]){1,255}(?<!\\s)(?![\\s\\S])",
  }, { type: "null" }],
};
const MEMBER: Schema = {
  type: "object",
  properties: {
    givenName: NAME,
    familyName: NAME,
    submitted: { type: "boolean" },
    confirmedAt: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$" },
  },
  required: ["givenName", "familyName", "submitted", "confirmedAt"],
  additionalProperties: false,
};
const TEAM_MEMBERS: Schema = { anyOf: [{ type: "array", items: MEMBER, minItems: 1, maxItems: 6 }, { type: "null" }] };

type Entry = { readonly properties: Record<string, Schema> & { readonly kind: { readonly const: string } } };
type History = { readonly properties: { readonly events: { readonly items: { readonly anyOf: readonly Entry[] } } } };

/** The 200 schema of student.submission-history.get with `teamMembers` allowed on a submission entry only. */
export function historyWithTeamMembers(schema: Schema): Schema {
  const { properties } = schema as unknown as History;
  const { events } = properties;
  const anyOf = events.items.anyOf.map((entry) => entry.properties.kind.const === "submission"
    ? { ...entry, properties: { ...entry.properties, teamMembers: TEAM_MEMBERS } }
    : entry);
  return { ...(schema as object), properties: { ...properties, events: { ...events, items: { ...events.items, anyOf } } } } as Schema;
}
