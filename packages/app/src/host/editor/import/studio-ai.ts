import type { StudioBlock } from "./studio-package";

/** What the student stated in Studio about a drawing that came from an AI tool (docs/PAKET.md in ductura/studio, `data.ai`). */
export type StudioAi = { tool: string; at: string; prompt?: string };

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function record(x: unknown): StudioAi | null {
  if (typeof x !== "object" || x === null) return null;
  const { tool, at, prompt } = x as Record<string, unknown>;
  if (typeof tool !== "string" || !tool.trim() || tool.length > 60) return null;
  if (typeof at !== "string" || !INSTANT.test(at) || !Number.isFinite(Date.parse(at))) return null;
  if (prompt === undefined) return { tool, at };
  return typeof prompt === "string" && prompt.length <= 12_000 ? { tool, at, prompt } : null;
}

/**
 * The package reader checks hashes, not the meaning of `data`, so every value is checked here.
 * `null`: nothing is stated, which does not mean that no tool was used. `unreadable`: something is stated but cannot be shown.
 */
export function studioAi(block: Pick<StudioBlock, "kind" | "data">): { rows: StudioAi[]; unreadable: boolean } | null {
  if (block.kind !== "image" && block.kind !== "sketch" && block.kind !== "model") return null;
  const ai = (block.data as { ai?: unknown } | null)?.ai;
  if (ai === undefined) return null;
  const all = Array.isArray(ai) ? ai.map(record) : [];
  const rows = all.filter((row): row is StudioAi => row !== null);
  return { rows, unreadable: !rows.length || rows.length !== all.length };
}
