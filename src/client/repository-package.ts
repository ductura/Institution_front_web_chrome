/**
 * The package of a defended thesis for the repository (NF-S-REPOZITORIJ-WEB; server NF-S-REPOZITORIJ-SRV).
 *
 * Only for the student owner. The second version (ED-NOV-02) carries the student's saved details and the submitted
 * attachments; its 404 is an older server or a mentorship that has ended, and then the first version answers. A 404 of
 * the first is a work the server does not show (another's, or not a thesis), 409 is "before the defense"; neither is
 * an empty package. Any other failure, and a second version that is not the contract's shape, is "unavailable".
 * Never throws.
 */

import { createApi, type ApiResult } from "./api";
import migrationContracts from "./migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "./schema-check";

const SECOND = "work.repository-package-second.get";
type Body<Id extends "work.repository-package.get" | typeof SECOND> = Extract<ApiResult<Id>, { ok: true }>["body"];
export type SecondPackage = Body<typeof SECOND>;
export type RepositoryPackage = Body<"work.repository-package.get"> | SecondPackage;

export type RepositoryPackageRead =
  | { readonly kind: "ready"; readonly value: RepositoryPackage }
  | { readonly kind: "not-found" }
  | { readonly kind: "not-defended" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "unavailable" };

export async function readRepositoryPackage(documentId: string, api = createApi()): Promise<RepositoryPackageRead> {
  try {
    const input = { params: { documentId }, query: undefined, body: undefined };
    const second = await api(SECOND, input);
    if (second.ok && !matchesSchema(migrationContracts[SECOND].responses["200"].content["application/json"].schema as Schema, second.body)) {
      return { kind: "unavailable" };
    }
    const r = !second.ok && second.status === 404 ? await api("work.repository-package.get", input) : second;
    if (r.ok) return { kind: "ready", value: r.body };
    if (r.status === 401 || r.code === "unauthorized" || r.code === "session_expired") return { kind: "signed-out" };
    if (r.status === 404 || r.code === "not_found") return { kind: "not-found" };
    if (r.status === 409) return { kind: "not-defended" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The bytes of the PDF from its base64 text; null when the text is not base64. */
export function pdfBytes(pdfBase64: string): Uint8Array | null {
  try {
    const raw = atob(pdfBase64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}
