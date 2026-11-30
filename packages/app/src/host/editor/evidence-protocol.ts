/**
 * SKP-8 (evidencija-426-me-401, orchestrator decision c.7262493825): the one
 * `ductus-protocol` state of the tab for the evidence commit route.
 *
 * - (a) One state per tab: the text editor (src/client/evidence-session-deps.ts),
 *   the spreadsheet page (sheet/SheetPage.tsx) and the slides session
 *   (slides/sync/use-slides-session.ts) all take `tabCommitProtocol` from here,
 *   so a tab never keeps two or three states that each pay their own 426.
 * - (b) The tab starts on protocol "1". A server without async signing answers
 *   "2" with 426 before it reads the body, so probing "2" by default made the
 *   first commit of every opened work a 426. "2" is probed only when the client
 *   is built with NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL=1, and then exactly as
 *   before (evidence-ingest.ts: one probe per tab, 426 to "2" falls back to "1").
 *
 * Nothing about the contract, the server or the checks of an answer changes:
 * a 426 to "1" is still `invalid`, a 202 under "1" is still not read as a
 * stored commit.
 *
 * Imports are without extension: src/client typechecks this file through
 * evidence-session-deps.ts, and its tsconfig takes no ".ts" imports.
 */

import type { ProtocolVersion } from "../../../../../src/client/api";
import { createCommitProtocol, type CommitProtocol } from "../../../../../src/client/evidence-ingest";

/** The build flag that turns on the probe of protocol "2". Only the exact text "1" does. */
export const ASYNC_COMMIT_FLAG = "NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL";

/** The protocol a tab starts on for the value of the build flag. */
export function startingCommitProtocol(flag: string | undefined): ProtocolVersion {
  return flag === "1" ? "2" : "1";
}

/**
 * The flag as the build left it. Next inlines a `NEXT_PUBLIC_` variable into
 * the browser bundle only for this literal member access; where no `process`
 * exists (a bundle without that replacement), the flag is off.
 */
function buildFlag(): string | undefined {
  return typeof process === "undefined" ? undefined : process.env.NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL;
}

/**
 * DAN-595 (QA c.6730803432): one state for the life of the tab, not one per
 * opened work or per kind of work. A 426 to "2" keeps the tab on "1" until a
 * reload, so the tab pays that 426 at most once, and only with the flag on.
 */
export const tabCommitProtocol: CommitProtocol = createCommitProtocol(startingCommitProtocol(buildFlag()));
