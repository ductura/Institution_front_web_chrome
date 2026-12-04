// ED-CIJELI (decision 16): what the student client really reads about the work's rules. Only the assignment's word
// range (requirements route) and the institution's text-check config (enabled checks, Lekta profile id) exist
// for a student; the faculty profile itself (citation style, tools, sections) has no student route yet.
import { createApi } from "../../../../../../src/client/api.ts";
import { fetchTextCheckConfig } from "../../../../../../src/client/text-check-config.ts";

export type RealRules = {
  wordRange: { min: number; max: number | null } | null;
  enabledChecks: number | null;
  lektaProfileId: string | null;
};

type Read = (assignmentId: string) => Promise<{ ok: true; body: unknown } | { ok: false }>;
const readRequirements: Read = (assignmentId) => createApi()("student.assignment-requirements.get", {
  params: { assignmentId }, query: undefined, body: undefined,
});

const rangeOf = (body: unknown): RealRules["wordRange"] => {
  const range = (body as { wordRange?: { min?: unknown; max?: unknown } | null } | null)?.wordRange;
  if (!range || typeof range.min !== "number") return null;
  return { min: range.min, max: typeof range.max === "number" ? range.max : null };
};

/** null when neither route answered; a missing part stays null so the dialog says "nedostupno" for it. */
export async function readRealRules(
  assignmentId: string,
  read: Read = readRequirements,
  config: typeof fetchTextCheckConfig = fetchTextCheckConfig,
): Promise<RealRules | null> {
  const [req, cfg] = await Promise.all([
    read(assignmentId).catch(() => ({ ok: false } as const)),
    config(assignmentId).catch(() => ({ kind: "unavailable" } as const)),
  ]);
  const wordRange = req.ok ? rangeOf(req.body) : null;
  const ok = cfg.kind === "ok";
  if (!req.ok && !ok) return null;
  return { wordRange, enabledChecks: ok ? cfg.config.enabledCheckIds.length : null, lektaProfileId: ok ? cfg.config.lektaProfileId : null };
}
