// PROC-DODATAK-WORD: the student's side of the add-in link, through the contract only (student.addin-link.get,
// .post, .delete and student.addin-record.get, addin-link-v1). A refusal is never an empty answer: "not found"
// (another student's or an unknown assignment reads the same), "signed out" and "unavailable" are states of their own.
import type { MigrationOperations } from "@/client/migration-contract-types.generated";
import type { createApi } from "@/client/api";

type Call = ReturnType<typeof createApi>;
type Output<Id extends keyof MigrationOperations> = MigrationOperations[Id]["success"]["body"];

export type LinkView = Output<"student.addin-link.get">;
export type Link = NonNullable<LinkView["link"]>;
export type AddinRecord = LinkView["records"][number];
export type RecordText = Output<"student.addin-record.get">;

export type Read<T> =
  | { readonly kind: "ok"; readonly value: T }
  | { readonly kind: "notFound" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export type CodeOutcome =
  | { readonly kind: "ok"; readonly code: string; readonly link: Link }
  | { readonly kind: "conflict" }
  | { readonly kind: "notFound" }
  | { readonly kind: "signedOut" }
  /** 503, a timeout, a broken connection: no code was shown. */
  | { readonly kind: "failed" };

export type EndOutcome =
  | { readonly kind: "ok"; readonly link: Link }
  | { readonly kind: "notFound" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "failed" };

const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);
const isSignedOut = (r: { readonly code: string }) => SIGNED_OUT.has(r.code);
const isNotFound = (r: { readonly status: number; readonly code: string }) => r.status === 404 || r.code === "not_found";

async function attempt<T>(run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch {
    return null;
  }
}

function refusal(r: { readonly status: number; readonly code: string }): "signedOut" | "notFound" | "unavailable" {
  if (isSignedOut(r)) return "signedOut";
  return isNotFound(r) ? "notFound" : "unavailable";
}

export async function readLink(call: Call, assignmentId: string): Promise<Read<LinkView>> {
  const r = await attempt(() => call("student.addin-link.get", { params: { assignmentId }, query: {}, body: undefined }));
  if (r === null) return { kind: "unavailable" };
  return r.ok ? { kind: "ok", value: r.body } : { kind: refusal(r) };
}

export async function newCode(call: Call, assignmentId: string): Promise<CodeOutcome> {
  const r = await attempt(() => call("student.addin-link.post", { params: { assignmentId }, query: undefined, body: undefined }));
  if (r === null) return { kind: "failed" };
  if (r.ok) return { kind: "ok", code: r.body.code, link: r.body.link };
  if (isSignedOut(r)) return { kind: "signedOut" };
  if (isNotFound(r)) return { kind: "notFound" };
  if (r.code === "conflict") return { kind: "conflict" };
  return { kind: "failed" };
}

export async function endLink(call: Call, assignmentId: string): Promise<EndOutcome> {
  const r = await attempt(() => call("student.addin-link.delete", { params: { assignmentId }, query: undefined, body: undefined }));
  if (r === null) return { kind: "failed" };
  if (r.ok) return { kind: "ok", link: r.body.link };
  if (isSignedOut(r)) return { kind: "signedOut" };
  return isNotFound(r) ? { kind: "notFound" } : { kind: "failed" };
}

export async function readRecord(call: Call, assignmentId: string, recordId: string): Promise<Read<RecordText>> {
  const r = await attempt(() => call("student.addin-record.get", { params: { assignmentId, recordId }, query: {}, body: undefined }));
  if (r === null) return { kind: "unavailable" };
  return r.ok ? { kind: "ok", value: r.body } : { kind: refusal(r) };
}
