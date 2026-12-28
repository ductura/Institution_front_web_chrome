import { createApi, type Input } from "./api";

const reads = {
  "teacher.course-work-grades.get": "params",
  "teacher.questionnaire-results.get": "params",
  "institution.admin-ai-records.get": "none",
  "institution.ai-levels.get": "none",
  "institution.role-expiries.get": "query",
  "institution.work-without-role.get": "query",
  "institution.admin-course-units.get": "query",
  "institution.study-status.get": "params",
  "institution.role-expiry.get": "params",
  "ops.certificates.get": "none",
  "ops.institution-exits.get": "none",
} as const;
type Read = keyof typeof reads;
type Write = "teacher.questionnaire-results.post" | "teacher.questionnaire-results.delete";

// The migration client validates both input and the complete server response.
async function request(id: Read | Write, part: "params" | "query" | "none", fields: Record<string, string | number>) {
  const values = part === "query" ? Object.fromEntries(Object.entries(fields).map(([k,v]) => [k, String(v)])) : fields;
  const input = { params: part === "params" ? values : undefined, query: part === "query" ? values : undefined, body: undefined };
  const result = await createApi()(id, input as Input<Read | Write>);
  if (!result.ok) throw Object.assign(new Error(result.code), { status: result.status, code: result.code });
  return result.body;
}
export function readExtra(id: Read, fields: Record<string, string | number> = {}): Promise<unknown> {
  return request(id, reads[id], fields);
}
export function writeExtra(id: Write, fields: { id: string }): Promise<unknown> {
  return request(id, "params", fields);
}
