// STE-KOD-1: the read side of searching the student's materials by a code, through the contract only
// (student.qual-codes.get, student.qual-materials.get, student.qual-segments.get). The contract has no search route, so
// the passages of each material are read one by one. A material that cannot be read is counted in `unreadable`, never
// taken for one without passages; "signed out", "unknown code" and "unavailable" are states of their own, not an empty list.
import type { createApi } from "@/client/api";
import { readCodes, readSegments } from "../qual-coding/read";
import { readMaterials } from "../qual-materials/read";
import { searchByCode, type Hit, type MaterialSegments } from "./model";

type Api = ReturnType<typeof createApi>;

export type SearchRead =
  | { readonly kind: "ok"; readonly hits: readonly Hit[]; readonly unreadable: number }
  | { readonly kind: "unknownCode" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

/** How many materials are read at once; the list holds at most 200. */
export const CONCURRENCY = 5;

export async function searchMaterialsByCode(call: Api, codeId: string, text = ""): Promise<SearchRead> {
  const codes = await readCodes(call);
  if (codes.kind === "signedOut" || codes.kind === "unavailable") return codes;
  if (!codes.codes.some((c) => c.id === codeId)) return { kind: "unknownCode" };
  const list = await readMaterials(call);
  if (list.kind !== "ok") return list;

  const read: (MaterialSegments | "unreadable" | "signedOut")[] = new Array(list.materials.length);
  let next = 0;
  const worker = async () => {
    for (let i = next++; i < list.materials.length; i = next++) {
      const m = list.materials[i];
      if (m === undefined) continue;
      const r = await readSegments(call, m.id);
      // A material deleted since the list was read has no passages to find.
      if (r.kind === "ok") read[i] = { materialId: m.id, title: m.title, segments: r.segments };
      else if (r.kind === "notFound") read[i] = { materialId: m.id, title: m.title, segments: [] };
      else read[i] = r.kind === "signedOut" ? "signedOut" : "unreadable";
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, list.materials.length) }, worker));

  if (read.includes("signedOut")) return { kind: "signedOut" };
  const unreadable = read.filter((r) => r === "unreadable").length;
  if (list.materials.length > 0 && unreadable === list.materials.length) return { kind: "unavailable" };
  const ok = read.filter((r): r is MaterialSegments => typeof r === "object");
  return { kind: "ok", hits: searchByCode(ok, codeId, text), unreadable };
}
