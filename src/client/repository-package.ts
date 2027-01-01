/**
 * The package of a defended thesis for the repository (NF-S-REPOZITORIJ-WEB; server NF-S-REPOZITORIJ-SRV).
 *
 * One read, `work.repository-package.get`, only for the student owner. 404 is a work the server does not show
 * (another's, or not a thesis), 409 is "before the defense"; neither is an empty package. Any other failure,
 * and any body that is not the contract's shape, is "unavailable". Never throws.
 */

import { createApi, type ApiResult } from "./api";

type Ok = Extract<ApiResult<"work.repository-package.get">, { ok: true }>["body"];
export type RepositoryPackage = Ok;

export type RepositoryPackageRead =
  | { readonly kind: "ready"; readonly value: RepositoryPackage }
  | { readonly kind: "not-found" }
  | { readonly kind: "not-defended" }
  | { readonly kind: "signed-out" }
  | { readonly kind: "unavailable" };

export async function readRepositoryPackage(documentId: string, api = createApi()): Promise<RepositoryPackageRead> {
  try {
    const r = await api("work.repository-package.get", { params: { documentId }, query: undefined, body: undefined });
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
