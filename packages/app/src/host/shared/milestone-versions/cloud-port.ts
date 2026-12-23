// PROC-DRIVE-WEB (PROC-DRIVE-SRV, Ustav C-14, C-45): the history of one stage's file kept in OneDrive or Google Drive.
// Listing, connecting and withdrawing go through the shared cloud client in src/client. Here are the two routes that
// bring the chosen versions into a stage as previews and name the source of a kept version.
// Nothing is kept until confirmVersion.
import type { ApiResult } from "@/client/api";
import { isFileRef, type CloudProvider } from "../../../../../../src/client/cloud-import";
import { answerWithKey } from "../actions/request-key";
import { writeOutcome } from "../actions/write-outcome";
import type { Call, PreviewBlock, VersionPreview } from "./port";

type Ok<Id extends Parameters<Call>[0]> = Extract<ApiResult<Id>, { ok: true }>["body"];
type CloudNode = Ok<"work.cloud-imports.milestone-versions.post">["versions"][number]["content"]["nodes"][number];

export const CLOUD_MAX_VERSIONS = 10;

export type CloudFailure = "notAllowed" | "signedOut" | "disabled" | "notConnected" | "notFound" | "invalid" | "expired" | "unavailable";
export type CloudStagePreview = VersionPreview & { readonly provider: CloudProvider; readonly providerSavedAt: string };
export type CloudStageResult =
  | { readonly kind: "previews"; readonly previews: readonly CloudStagePreview[] }
  /** "unknown": the answer was lost, so the server may have read the versions; the same choice goes again with the same key. */
  | { readonly kind: "empty" | "unknown" | CloudFailure };
export type CloudSource = { readonly provider: CloudProvider; readonly providerSavedAt: string };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const textOf = (node: CloudNode) => node.children.map((child) => child.text).join("");

function failure(result: { status: number; code?: string }): CloudFailure {
  if (result.status === 401) return "signedOut";
  switch (result.code) {
    case "import_not_allowed": return "notAllowed";
    case "cloud_import_disabled": return "disabled";
    case "cloud_not_connected": return "notConnected";
    case "not_found": return "notFound";
    case "invalid_input": case "invalid_document": return "invalid";
    default: return "unavailable";
  }
}

/** The previews of the chosen versions (1 to 10) of one provider file, for one stage. The server keeps nothing yet. */
export async function previewCloudStage(
  call: Call, documentId: string, provider: CloudProvider, milestoneId: string, fileRef: string, versionIds: readonly string[],
): Promise<CloudStageResult> {
  if (!isFileRef(fileRef) || versionIds.length === 0 || versionIds.length > CLOUD_MAX_VERSIONS) return { kind: "invalid" };
  try {
    const content = { fileRef, versionIds: [...versionIds] };
    const result = await answerWithKey(`work.cloud-imports.milestone-versions.post:${documentId}:${provider}:${milestoneId}`, content, (requestKey) =>
      call("work.cloud-imports.milestone-versions.post", { params: { documentId, provider, milestoneId }, query: undefined, body: { ...content, requestKey } }),
    { expected: ({ body }) => body.versions.length === versionIds.length
      && body.versions.every((version) => same(version.milestoneId, milestoneId) && version.provider === provider) });
    if (!result.ok) {
      const kind = failure(result);
      return { kind: kind === "unavailable" && writeOutcome(result).kind === "unconfirmed" ? "unknown" : kind };
    }
    if (result.body.versions.length !== versionIds.length) return { kind: "unknown" };
    const previews: CloudStagePreview[] = [];
    for (const body of result.body.versions) {
      if (!same(body.milestoneId, milestoneId) || body.provider !== provider) return { kind: "unknown" };
      const blocks: PreviewBlock[] = body.content.nodes
        .map((node) => ({ heading: node.type === "heading", text: textOf(node) }))
        .filter((block) => block.text.trim() !== "");
      if (blocks.length === 0) return { kind: "empty" };
      previews.push({
        versionId: body.versionId, milestoneId: body.milestoneId, contentSha256: body.contentSha256, fileFormat: body.fileFormat,
        blocks, provider: body.provider, providerSavedAt: body.providerSavedAt,
      });
    }
    return { kind: "previews", previews };
  } catch {
    return { kind: "unknown" };
  }
}

/** The provider and its time; "file" only when the server says the version has no cloud source (404); "unknown" on any other failure. */
export async function readCloudSource(call: Call, documentId: string, versionId: string): Promise<CloudSource | "file" | "unknown"> {
  try {
    const result = await call("work.milestone-versions.cloud-source.get", { params: { documentId, versionId }, query: undefined, body: undefined });
    if (!result.ok) return result.status === 404 ? "file" : "unknown";
    if (!same(result.body.versionId, versionId)) return "unknown";
    return { provider: result.body.provider, providerSavedAt: result.body.providerSavedAt };
  } catch {
    return "unknown";
  }
}
