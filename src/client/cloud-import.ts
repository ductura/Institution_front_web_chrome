// F4-PM2-R21 (M8.11, D-198 t. 1): reading the saved versions of a file kept in
// OneDrive / SharePoint ("microsoft") or Google Drive ("google"). The student
// connects the provider, names the file, picks one of the versions the provider
// listed, and gets the same preview as for a file upload. The text enters the
// work only through confirmImport (`work.imports.confirm.post`) in ./import.
// Every call goes through createApi with the generated contract; an answer of an
// unknown shape is "unavailable", never a partial list or preview.
import { answerWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import { createApi } from "./api";
import { blockText, countWords, type ImportBlock, type ImportPreview } from "./import";

export type CloudProvider = "microsoft" | "google";
export const CLOUD_PROVIDERS: readonly CloudProvider[] = ["microsoft", "google"];

export type CloudProviderState = { provider: CloudProvider; enabled: boolean; connected: boolean };
export type CloudVersion = { versionId: string; savedAt: string; byteLength: number | null };

type Failure = { kind: "notAllowed" | "signedOut" | "disabled" | "notConnected" | "notFound" | "invalid" | "unavailable" };
export type ProvidersResult = { kind: "providers"; providers: CloudProviderState[] } | Failure;
export type ConnectResult = { kind: "consent"; authorizationUrl: string; expiresAt: string } | Failure;
export type VersionsResult = { kind: "versions"; versions: CloudVersion[] } | Failure;
export type CloudPreviewResult = { kind: "preview"; preview: ImportPreview } | { kind: "empty" } | Failure;
export type DisconnectResult = { kind: "disconnected" } | Failure;

type Api = ReturnType<typeof createApi>;

const FILE_REF = /^[A-Za-z0-9!._-]{1,256}(?::[A-Za-z0-9!._-]{1,256})?$/;
export const isFileRef = (value: string) => FILE_REF.test(value);

function failure(result: { status: number; code?: string }): Failure {
  if (result.status === 401) return { kind: "signedOut" };
  switch (result.code) {
    case "import_not_allowed": return { kind: "notAllowed" };
    case "cloud_import_disabled": return { kind: "disabled" };
    case "cloud_not_connected": return { kind: "notConnected" };
    case "not_found": return { kind: "notFound" };
    case "invalid_input": return { kind: "invalid" };
    default: return { kind: "unavailable" };
  }
}

/** Which providers the institution switched on and which of them this student connected. */
export async function cloudProviders(call: Api = createApi()): Promise<ProvidersResult> {
  try {
    const result = await call("cloud-imports.providers.get", { params: undefined, query: undefined, body: undefined });
    if (!result.ok) return failure(result);
    return { kind: "providers", providers: result.body.providers.map(({ provider, enabled, connected }) => ({ provider, enabled, connected })) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The provider's consent page; the student returns to `returnPath` (a path of this site). */
export async function connectCloud(documentId: string, provider: CloudProvider, returnPath: string, api: Api = createApi()): Promise<ConnectResult> {
  try {
    const result = await api("work.cloud-imports.connect.post", { params: { documentId, provider }, query: undefined, body: { returnPath } });
    if (!result.ok) return failure(result);
    return { kind: "consent", authorizationUrl: result.body.authorizationUrl, expiresAt: result.body.expiresAt };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Withdraws the access; the contract answers 204 with no body. */
export async function disconnectCloud(provider: CloudProvider, api: Api = createApi()): Promise<DisconnectResult> {
  try {
    const result = await api("cloud-imports.disconnect.post", { params: { provider }, query: undefined, body: undefined });
    return result.ok ? { kind: "disconnected" } : failure(result);
  } catch {
    return { kind: "unavailable" };
  }
}

/** The versions the provider listed for one file, newest first. Never claims to be complete. */
export async function cloudVersions(documentId: string, provider: CloudProvider, fileRef: string, api: Api = createApi()): Promise<VersionsResult> {
  if (!isFileRef(fileRef)) return { kind: "invalid" };
  try {
    const result = await api("work.cloud-imports.versions.get", { params: { documentId, provider }, query: { fileRef }, body: undefined });
    if (!result.ok) return failure(result);
    if (result.body.provider !== provider || result.body.fileRef !== fileRef) return { kind: "unavailable" };
    const versions = result.body.versions.map(({ versionId, savedAt, byteLength }) => ({ versionId, savedAt, byteLength }));
    return { kind: "versions", versions: versions.sort((a, b) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0)) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The preview of one version; confirming it is `confirmImport` of ./import, as for a file. */
export async function previewCloudVersion(documentId: string, provider: CloudProvider, fileRef: string, versionId: string, api: Api = createApi()): Promise<CloudPreviewResult> {
  if (!isFileRef(fileRef)) return { kind: "invalid" };
  try {
    const content = { fileRef, versionId };
    const result = await answerWithKey(`work.cloud-imports.versions.post:${documentId}:${provider}`, content, (requestKey) =>
      api("work.cloud-imports.versions.post", { params: { documentId, provider }, query: undefined, body: { ...content, requestKey } }));
    if (!result.ok) return failure(result);
    const body = result.body;
    const blocks: ImportBlock[] = body.content.nodes.map((node): ImportBlock => {
      const children = node.children.map(({ text, marks }) => ({ type: "text" as const, text, marks: [...marks] }));
      return node.type === "heading" ? { type: "heading", level: node.level, children } : { type: node.type, children };
    }).filter((block) => blockText(block).trim() !== "");
    if (blocks.length === 0) return { kind: "empty" };
    return {
      kind: "preview",
      preview: { importId: body.importId, manifestSha256: body.manifestSha256, format: body.fileFormat, fileName: body.fileName, blocks, words: countWords(blocks), expiresAt: body.expiresAt },
    };
  } catch {
    return { kind: "unavailable" };
  }
}
