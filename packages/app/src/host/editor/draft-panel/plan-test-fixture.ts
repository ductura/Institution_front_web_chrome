import { EMPTY_PLAN, samePlan, type DraftPlan } from "./draft-model";
import type { PlanApi as VersionedApi, PlanSnapshot } from "./plan-api";

export type PlanRead = { kind: "ready"; plan: DraftPlan } | { kind: "signedOut" | "unavailable" };
export type PlanWrite = "saved" | "signedOut" | "unavailable";
export type PlanApi = {
  read(document: string, signal?: AbortSignal): Promise<PlanRead>;
  write(document: string, plan: DraftPlan, keys: readonly string[] | undefined, signal?: AbortSignal): Promise<PlanWrite>;
};

const adapters = new WeakMap<PlanApi, VersionedApi>();

/** Supplies protocol metadata to existing component fixtures that own the fake document contents. */
export function versionedTestApi(fake: PlanApi): VersionedApi {
  const found = adapters.get(fake);
  if (found) return found;
  const versions = new Map<string, PlanSnapshot>();
  const observe = (id: string, plan: DraftPlan, wrote = false): PlanSnapshot => {
    const previous = versions.get(id);
    const empty = samePlan(plan, EMPTY_PLAN);
    if (previous && !wrote && samePlan(previous.plan, plan)) return previous;
    const stateVersion = previous ? String(BigInt(previous.stateVersion) + 1n) : empty ? "0" : "1";
    const result = { plan, stateVersion, lastClearedVersion: empty ? stateVersion : previous?.lastClearedVersion ?? "0" };
    versions.set(id, result);
    return result;
  };
  const adapter: VersionedApi = {
    async read(id, signal) {
      const read = await fake.read(id, signal);
      return read.kind === "ready" ? { kind: "ready", ...observe(id, read.plan) } : read;
    },
    async write(id, plan, expected, keys, signal) {
      if (versions.get(id)?.stateVersion !== expected) return { kind: "conflict" };
      const result = await fake.write(id, plan, keys, signal);
      return result === "saved" ? { kind: "saved", ...observe(id, plan, true) } : { kind: result };
    },
  };
  adapters.set(fake, adapter);
  return adapter;
}
