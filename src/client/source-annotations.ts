import { browserTransport, createApi, type ApiOptions, type ApiResult } from "./api";

type Success = Extract<ApiResult<"work.source-annotations.get">, { ok: true }>;
/** A mark on a page of a source PDF; the PDF itself stays on the device. */
export type SourceAnnotation = Success["body"]["annotations"][number];
export type AnnotationDraft = { page: number; quote: string; textStart: number; textEnd: number; note: string | null };

const fresh = (options: ApiOptions) => {
  const transport = options.fetchImpl ?? browserTransport;
  return createApi({ ...options, fetchImpl: (url, init) => transport(url, { ...init, cache: "no-store" }) });
};

/** `null` when the marks could not be read, so an empty list always means "none". */
export async function readSourceAnnotations(
  documentId: string, sourceId: string, options: ApiOptions = {},
): Promise<readonly SourceAnnotation[] | null> {
  try {
    const result = await fresh(options)("work.source-annotations.get", {
      params: { id: documentId, sourceId }, query: undefined, body: undefined,
    });
    return result.ok ? result.body.annotations : null;
  } catch {
    return null;
  }
}

export async function createSourceAnnotation(
  documentId: string, sourceId: string, draft: AnnotationDraft, options: ApiOptions = {},
): Promise<SourceAnnotation | null> {
  try {
    const result = await fresh(options)("work.source-annotations.post", {
      params: { id: documentId, sourceId }, query: undefined, body: draft,
    });
    return result.ok ? result.body : null;
  } catch {
    return null;
  }
}

export async function deleteSourceAnnotation(
  documentId: string, sourceId: string, annotationId: string, options: ApiOptions = {},
): Promise<boolean> {
  try {
    const result = await fresh(options)("work.source-annotations.delete", {
      params: { id: documentId, sourceId }, query: { annotationId }, body: undefined,
    });
    // Already gone (removed on another device) is the state that was asked for.
    return result.ok || (result.status === 404 && result.code === "not_found");
  } catch {
    return false;
  }
}
