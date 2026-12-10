import type { SystemHealth } from "./read";

/** NF-O-VERZIJA-WEB: the version of this web client and the server pair it was built and tested against. */
export const WEB_VERSION = "0.1.0";
/** The contract major the generated client in `src/client` speaks; a different major is an unexpected pair. */
export const EXPECTED_API_MAJOR = 1;

export type VersionWarning = "clientTooOld" | "apiMajorDiffers" | "cannotCompare";

type Parsed = readonly [number, number, number];

/** Strict MAJOR.MINOR.PATCH, as the contract pattern; anything else is not a version and is never compared. */
export function parseVersion(value: string | undefined): Parsed | null {
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value ?? "");
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function isOlder(a: Parsed, b: Parsed): boolean {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i]! < b[i]!;
  return false;
}

/** Warnings for a mismatch between the server's report and the expected pair; empty when the pair is as expected. */
export function versionWarnings(health: SystemHealth["health"], web: string = WEB_VERSION, apiMajor: number = EXPECTED_API_MAJOR): VersionWarning[] {
  const warnings: VersionWarning[] = [];
  const mine = parseVersion(web);
  const min = parseVersion(health.minClientVersion);
  const server = parseVersion(health.apiVersion);
  if (mine && min && isOlder(mine, min)) warnings.push("clientTooOld");
  if (server && server[0] !== apiMajor) warnings.push("apiMajorDiffers");
  if (!server || !min || !mine) warnings.push("cannotCompare");
  return warnings;
}
