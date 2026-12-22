import codec from "./studio-codec.js";

export type StudioEvent = {
  at: string; hash: string; type: string; timing: string;
  source?: { kind: string; file?: string }; group?: string; payload?: string | null;
};
export type StudioBlock = {
  id: string; kind: "text" | "sketch" | "ink" | "model" | "code" | "image";
  title: string; data: unknown; assets: { name: string; type: string; bytes: Uint8Array }[];
  hash: string; exportedAt: string; history: StudioEvent[] | null; fromVariant: string | null;
  historyOmitted?: boolean;
};
type Origin = { exportedAt: string; studio: string };
const origins = new WeakMap<StudioBlock, Origin>();
export const STUDIO_UPLOAD_MAX = 2 * 1024 * 1024;
const invalid = "Paket je oštećen ili ne odgovara formatu Studija. Ponovno ga izvezi.";
const selection = "Ponovno odaberi blokove iz jedne datoteke.";

function isRow(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function assertContent(block: Pick<StudioBlock, "kind" | "data" | "assets">) {
  const { data, kind, assets } = block;
  if (!isRow(data)) throw new Error(invalid);
  if (kind === "text") {
    if (data.format !== "ductura-tekst-1" || !Array.isArray(data.paragraphs) || !data.paragraphs.length ||
        !data.paragraphs.every((p: unknown) => isRow(p) && typeof p.style === "string" && typeof p.text === "string") ||
        assets.length) throw new Error(invalid);
  } else if (kind === "code") {
    if (!Array.isArray(data.files) || !data.files.length ||
        !data.files.every((f: unknown) => isRow(f) && typeof f.name === "string" && typeof f.body === "string") ||
        assets.length !== 1 || assets[0]?.type !== "application/x-ipynb+json") throw new Error(invalid);
  } else {
    const pictures = assets.filter(a => a.type === "image/png");
    const png = pictures[0]?.bytes;
    if (pictures.length !== 1 || !png || png.length < 33 ||
        ![137,80,78,71,13,10,26,10].every((v,i) => png[i] === v)) throw new Error(invalid);
    const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const pixels = header.getUint32(16) * header.getUint32(20);
    if (!pixels || pixels > 32000000) throw new Error("Smanji sliku u Studiju pa ponovno izvezi paket.");
  }
}

async function scoped(block: Pick<StudioBlock, "kind" | "data" | "history">) {
  const events = block.history;
  if (!events?.length) return null;
  if (events.some(e => !e.hash || e.source?.kind !== "studio" || e.source.file !== undefined || e.payload != null)) return null;
  if (block.kind === "text") {
    const { paragraphs } = block.data as { paragraphs: { style: string; text: string }[] };
    const digest = await codec.sha256(JSON.stringify(paragraphs.map(({style,text}) => ({style,text}))));
    // Earlier exporters attached the entire notebook's edit log to every chapter.
    if (events.some(e => e.group !== "platno" && e.group !== "tekst-" + digest.slice(0,20))) return null;
  }
  return events;
}

// File bytes are immutable. Reuse the digest for resume without retaining bytes
// or reading the selected package a second time.
const digests = new WeakMap<File, string>();
export async function studioFileDigest(file: File): Promise<string> {
  const prior = digests.get(file);
  if (prior) return prior;
  if (!file.size || file.size > codec.MAX_BYTES) throw new Error(invalid);
  const digest = await codec.sha256(new Uint8Array(await file.arrayBuffer()));
  digests.set(file, digest);
  return digest;
}

export async function readStudioFile(file: File): Promise<StudioBlock[]> {
  if (!file.size || file.size > codec.MAX_BYTES) throw new Error("Odaberi paket Studija veličine do 48 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const magic = new TextDecoder().decode(bytes.subarray(0,8));
  if (magic === "DUCTURA7" || magic === "DUCTURA8") {
    throw new Error("Ovo je osobna kopija. Otvori je u Studiju i odaberi „Izvezi za Ducturu”.");
  }
  const result = await codec.readPackage(bytes).catch(() => null);
  // A failed reader may also contain partial results. Never present these.
  if (!result?.ok || !result.blocks.length) throw new Error(invalid);
  const { exportedAt, studio } = result.manifest;
  if (!Number.isFinite(Date.parse(exportedAt))) throw new Error(invalid);
  digests.set(file, await codec.sha256(bytes));
  const origin = { exportedAt, studio };
  return Promise.all(result.blocks.map(async (b,i) => {
    const meta = result.manifest.blocks[i];
    if (!meta || meta.id !== b.id) throw new Error(invalid);
    assertContent(b);
    const history = await scoped(b);
    const block: StudioBlock = { id:b.id, kind:b.kind, title:b.title, data:b.data, assets:b.assets,
      hash:meta.hash, exportedAt, fromVariant:b.fromVariant, history, historyOmitted:!!b.history?.length && !history };
    origins.set(block, origin);
    return block;
  }));
}

// Only the selected, revalidated blocks can leave the browser. Preserve the export
// date to make a retry byte-identical, even after re-opening the original file.
export async function selectedPackage(blocks: StudioBlock[], includeHistory: boolean) {
  const origin = blocks[0] && origins.get(blocks[0]);
  if (!origin || blocks.some(b => origins.get(b) !== origin)) throw new Error(selection);
  const items = blocks.map(({kind,title,data,assets,fromVariant,history}) =>
    ({kind,title,data,assets,fromVariant,history:includeHistory ? history : null}));
  const bytes = await codec.createPackage({blocks:items,studioVersion:origin.studio,exportedAt:origin.exportedAt});
  if (bytes.length > STUDIO_UPLOAD_MAX) throw new Error("Odabir prelazi 2 MiB. Odaberi manje blokova ili smanji priloge u Studiju.");
  const checked = await codec.readPackage(bytes);
  if (!checked.ok || checked.blocks.length !== blocks.length ||
      checked.blocks.some((b,i) => b.id !== blocks[i]?.id || checked.manifest.blocks[i]?.hash !== blocks[i]?.hash)) {
    throw new Error(selection);
  }
  return {bytes,packageHash:checked.manifest.packageHash};
}
