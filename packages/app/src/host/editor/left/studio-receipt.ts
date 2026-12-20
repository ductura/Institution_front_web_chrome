import { createApi } from "@/client/api";

export type Stamp = { blockId: string; exportedAt: string };
export type StudioReceipt = {
  kind: "text" | "sketch" | "ink" | "model" | "code" | "image";
  importedAt: string;
  steps: number | null;
  hash: string;
};

// The server authorizes this separately from the shared replay. Drop the
// raw step list before returning to React. Never query while replaying.
export async function readStudioReceipt(documentId: string, stamp: Stamp, call = createApi()): Promise<StudioReceipt | null> {
  try {
    const reply = await call("work.imports.studio.get", {
      params: { documentId, blockId: stamp.blockId }, query: undefined, body: undefined,
    });
    if (!reply.ok) return null;
    const r = reply.body;
    if (r.blockId !== stamp.blockId || r.exportedAt !== stamp.exportedAt
      || new Date(r.importedAt).toISOString() !== r.importedAt) return null;
    return { kind: r.kind, importedAt: r.importedAt, steps: r.history?.length ?? null, hash: r.hash };
  } catch {
    return null;
  }
}
