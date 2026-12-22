// LM-POPRAVI-ADMIN-WEB-LOGIKA: the per-faculty switch of Lekta's repair in the editor, in the application
// administrator's hands (not the faculty's). Two routes of the shared client:
//   app-admin.lekta-editor-repair.get -> 200 { faculties: [{ slug, displayName, enabled, changedAt }] }
//   app-admin.lekta-editor-repair.put { enabled } for one slug -> 204.
// Nothing here counts or bills repairs: switching it on is part of the plan or contract between the owner and the faculty.
import { createApi, type ApiOptions } from "@/client/api";

export type Faculty = { readonly slug: string; readonly displayName: string; readonly enabled: boolean; readonly changedAt: string | null };
export type RepairRead = { kind: "ready"; faculties: readonly Faculty[] } | { kind: "signedOut" | "forbidden" | "unavailable" };
export type RepairState = RepairRead | { kind: "loading" };
export type RefusedReason = "forbidden" | "invalid" | "unavailable";
/** A change counts only when the server confirmed it with 204; everything short of that is "unconfirmed", never done. */
export type RepairAnswer = { kind: "confirmed" } | { kind: "refused"; reason: RefusedReason } | { kind: "unconfirmed" };

export type RepairSource = {
  readonly read: () => Promise<RepairRead>;
  readonly set: (slug: string, enabled: boolean) => Promise<RepairAnswer>;
};

const SLUG = /^[a-z0-9-]{2,32}$/; // the contract's own pattern for a faculty slug
const DAY_TIME = /^\d{4}-\d{2}-\d{2}T/;

/** Strict: a wrong shape is "unavailable", never an empty list or a faculty shown as off. */
export function parseFaculties(body: unknown): readonly Faculty[] | null {
  if (typeof body !== "object" || body === null || !Array.isArray((body as { faculties?: unknown }).faculties)) return null;
  const out: Faculty[] = [];
  const seen = new Set<string>();
  for (const item of (body as { faculties: unknown[] }).faculties) {
    if (typeof item !== "object" || item === null) return null;
    const o = item as Record<string, unknown>;
    if (typeof o.slug !== "string" || !SLUG.test(o.slug) || seen.has(o.slug)) return null;
    if (typeof o.displayName !== "string" || o.displayName.trim() === "" || o.displayName.length > 320) return null;
    if (typeof o.enabled !== "boolean") return null;
    if (!(o.changedAt === null || (typeof o.changedAt === "string" && DAY_TIME.test(o.changedAt)))) return null;
    seen.add(o.slug);
    out.push({ slug: o.slug, displayName: o.displayName, enabled: o.enabled, changedAt: o.changedAt });
  }
  return out;
}

export async function readRepair(options?: ApiOptions): Promise<RepairRead> {
  try {
    const answer = await createApi(options)("app-admin.lekta-editor-repair.get", { params: undefined, query: {}, body: undefined });
    if (answer.ok) {
      const faculties = parseFaculties(answer.body);
      return faculties === null ? { kind: "unavailable" } : { kind: "ready", faculties };
    }
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "forbidden" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}

export async function setRepair(slug: string, enabled: boolean, options?: ApiOptions): Promise<RepairAnswer> {
  if (!SLUG.test(slug)) return { kind: "refused", reason: "invalid" };
  try {
    const answer = await createApi(options)("app-admin.lekta-editor-repair.put", { params: { slug }, query: undefined, body: { enabled } });
    if (answer.ok) return answer.status === 204 ? { kind: "confirmed" } : { kind: "unconfirmed" };
    // 403 `forbidden` is the refusal of the account; any other 403 is the mutation guard (origin) and never reads as done.
    if (answer.status === 403 && answer.code === "forbidden") return { kind: "refused", reason: "forbidden" };
    if (answer.status === 422) return { kind: "refused", reason: "invalid" };
    if (answer.status === 503) return { kind: "refused", reason: "unavailable" };
  } catch {
    return { kind: "unconfirmed" };
  }
  return { kind: "unconfirmed" };
}

export const serverRepairSource: RepairSource = { read: () => readRepair(), set: (slug, enabled) => setRepair(slug, enabled) };
