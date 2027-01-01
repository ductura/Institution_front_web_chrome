// ED-NOV-02: reads and writes what goes with the work into a repository (`work.repository-details`). The answer is
// checked against the contract's own schema. A 404 is an older server, another's work or one without a mentorship:
// the frame then hides the section.
import type { createApi } from "../../../../../../src/client/api";
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import { settleWrite, type WriteOutcome } from "../../shared/actions/write-outcome";
import type { SectionRead } from "../model";

export type Call = ReturnType<typeof createApi>;
const GET = "work.repository-details.get";
const PUT = "work.repository-details.put";
const ask = (call: Call, documentId: string) => call(GET, { params: { documentId }, query: undefined, body: undefined });
const send = (call: Call, documentId: string, body: Parameters<typeof call<typeof PUT>>[1]["body"]) =>
  call(PUT, { params: { documentId }, query: undefined, body });

export type Kept = Extract<Awaited<ReturnType<typeof ask>>, { ok: true }>["body"];
export type Details = Kept["details"];
export type Rule = Kept["required"][number];

const isKept = (body: unknown): body is Kept =>
  matchesSchema(migrationContracts[GET].responses["200"].content["application/json"].schema as Schema, body);

export async function readDetails(call: Call, documentId: string): Promise<SectionRead<Kept>> {
  const answer = await ask(call, documentId);
  if (!answer.ok) return { kind: answer.status === 404 ? "notFound" : "unavailable" };
  return isKept(answer.body) ? { kind: "ready", value: answer.body } : { kind: "unavailable" };
}

export type Saved = WriteOutcome<Awaited<ReturnType<typeof send>>>;
export const saveDetails = (call: Call, documentId: string, expectedVersion: number, details: Details): Promise<Saved> =>
  settleWrite(() => send(call, documentId, { expectedVersion, ...details }), { expected: ({ body }) => isKept(body) });
