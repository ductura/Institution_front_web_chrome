import { createApi } from "@/client/api";
import { postViaApi, toBase64 } from "@/client/work-attachments";
import { withoutMetadata } from "@/components/editor/rich/table-image/strip-metadata";
import { isSourceId } from "@/domain/document/schema";
import codec from "./studio-codec.js";
import { selectedPackage, type StudioBlock } from "./studio-package";

type Attachment = { attachmentId: string; attachmentSha256: string };
export type StudioReceipt = {
  importId: string; packageHash: string; acceptedIds: string[]; skippedIds: string[];
  repeated: boolean; attachments: Record<string, Attachment>;
};
// Only the open dialog owns this checkpoint. It contains no file or image bytes.
// A failed upload can resume after the last acknowledged image, on explicit retry.
export type StudioTransfer = {
  current?: () => boolean;
  checkpoint?: { documentId: string; assignmentId?: string; receipt: StudioReceipt };
};
const retry = "Nije moguće potvrditi uvoz. Pokušaj ponovno s istim odabirom.";
const incomplete = "Uvoz je zabilježen, ali prijenos slike nije dovršen. Pokušaj ponovno s istim paketom i odabirom.";

// The Studio projection is the hash of the metadata-stripped PNG. The ordinary
// picker may resize or re-encode a large image, invalidating that projection.
// Match the attachment route's IHDR, side, IDAT and IEND limits before any POST.
function studioPng(raw: Uint8Array) {
  const bytes = withoutMetadata(raw, "image/png");
  const invalid = "Slika nije prikladna za prilog. Ponovno je izvezi iz Studija.";
  if (!bytes || bytes.length < 57 || ![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((v,i) => bytes[i] === v) ||
      ![0,0,0,0,73,69,78,68,174,66,96,130].every((v,i) => bytes[bytes.length - 12 + i] === v)) throw new Error(invalid);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16), height = view.getUint32(20);
  if (!width || !height || width > 20_000 || height > 20_000 || width * height > 32_000_000) {
    throw new Error("Smanji sliku u Studiju pa ponovno izvezi paket.");
  }
  let hasPixels = false;
  for (let offset = 8; offset < bytes.length - 12;) {
    const length = view.getUint32(offset);
    const kind = view.getUint32(offset + 4);
    if (kind === 0x49454e44) throw new Error(invalid); // premature IEND
    if (kind === 0x49444154 && length) hasPixels = true; // IDAT
    offset += length + 12;
  }
  if (!hasPixels) throw new Error(invalid);
  return bytes;
}

// Only invoked by the confirmation button. No network during file selection,
// parsing or preview. Request bytes are reproducible for a lost-response retry.
export async function confirmStudioImport(
  documentId: string, blocks: StudioBlock[], includeHistory: boolean,
  assignmentId?: string, call = createApi(), transfer: StudioTransfer = {},
): Promise<StudioReceipt> {
  const { bytes, packageHash } = await selectedPackage(blocks,includeHistory);
  const visual = blocks.flatMap(block => {
    const asset = block.assets.find(a => a.type === "image/png");
    return asset ? [{ id: block.id, png: studioPng(asset.bytes) }] : [];
  });
  if (!documentId || (visual.length && !assignmentId)) throw new Error("Otvori rad u zadatku prije uvoza.");
  const checkActive = () => { if (transfer.current?.() === false) throw new Error(retry); };
  checkActive();
  const saved = transfer.checkpoint;
  if (saved && (saved.documentId !== documentId || saved.assignmentId !== assignmentId ||
      saved.receipt.packageHash !== packageHash)) throw new Error(incomplete);
  const receipt = saved?.receipt ?? await requestReceipt(call, documentId, blocks, bytes, packageHash);
  checkActive();
  transfer.checkpoint = { documentId, assignmentId, receipt };
  const accepted = new Set(receipt.acceptedIds);
  const { attachments } = receipt;
  // Keep the existing assignment-bound image pipeline and its metadata removal.
  // Never send an SVG to the image host or execute a notebook.
  for (const block of visual) {
    checkActive();
    if (!accepted.has(block.id) || attachments[block.id]) continue;
    if (!assignmentId) throw new Error(incomplete);
    const sha256 = await codec.sha256(block.png);
    checkActive();
    const answer = await postViaApi(call, assignmentId)({ bytes: block.png, type: "image/png", sha256 }).catch(() => null);
    if (!answer || !isSourceId(answer.attachmentId)) throw new Error(incomplete);
    attachments[block.id] = answer;
  }
  checkActive();
  delete transfer.checkpoint;
  return receipt;
}

async function requestReceipt(
  call: ReturnType<typeof createApi>, documentId: string, blocks: StudioBlock[], bytes: Uint8Array, packageHash: string,
): Promise<StudioReceipt> {
  const result = await call("work.imports.studio.post", {
    params: { documentId }, query: undefined, body: { fileBase64: toBase64(bytes), packageHash },
  }).catch(() => null);
  if (!result?.ok) {
    switch (result?.status) {
      case 401: throw new Error("Za nastavak se ponovno prijavi u Ducturu.");
      case 403: case 404: throw new Error("Uvoz u ovaj rad nije dostupan.");
      case 413: throw new Error("Odabir prelazi dopuštenu veličinu za ovaj rad. Odaberi manje blokova.");
      case 415: case 422: throw new Error("Provjera paketa nije uspjela. Ponovno izvezi blokove iz Studija.");
      default: throw new Error(retry);
    }
  }
  const receipt = result.body;
  const ids = [...receipt.acceptedIds, ...receipt.skippedIds];
  const known = new Set(ids);
  if (receipt.packageHash !== packageHash || ids.length !== blocks.length ||
      known.size !== blocks.length || blocks.some(b => !known.has(b.id))) throw new Error(retry);
  return { ...receipt, attachments: {} };
}
