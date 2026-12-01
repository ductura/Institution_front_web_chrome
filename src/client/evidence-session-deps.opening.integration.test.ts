// @vitest-environment node
/**
 * SKP-8 (evidencija-426-me-401): opening a work as the work pages do it, the
 * session read first (EditorPage.scope.ts, GET /api/v1/me), then the open
 * route, then the first commit, against a fake server that, like a server
 * without async signing, answers protocol "2" with 426 before it reads the
 * body. The fake records every request in order with its status.
 *
 * - The tab's commit protocol starts at "1" (host/editor/evidence-protocol.ts),
 *   so the first commit of an opened work is not a 426 and reaches SYNCED.
 * - The order of requests is recorded so a 401 on /api/v1/me would show where
 *   it came in. In this flow the session is read once, before anything else,
 *   and nothing after the commit reads it again; see the PR for what that does
 *   and does not say about the 401 seen on a real stack.
 *
 * Every key, id and text is invented.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { BuiltSegment } from "../../packages/editor-core/src/editor";
import type { AtomicDexieJournal } from "../../packages/editor-core/src/journal/atomic-dexie-journal";
import { capture, DOC, journalKit, json, PROFILE, R0, save, server, trusted, UTC, type Chain } from "../../packages/editor-core/src/sync/runner/evidence-test-kit";
import { tabCommitProtocol } from "../../packages/app/src/host/editor/evidence-protocol";
import { readJournalScope } from "../components/editor/EditorPage.scope";
import { encodeBase64, type FetchLike } from "./evidence-ingest";
import { browserEvidenceSessionDeps, type BrowserEvidenceInput } from "./evidence-session-deps";

const ORIGIN = "https://ustanova.invalid";
const ASSIGNMENT = "55555555-5555-4555-8555-555555555555";
const SCOPE = "a".repeat(64);
const TAG = "oznaka-sesije-izmisljena-1";
const source = { navigator: { onLine: true }, addEventListener: () => {}, removeEventListener: () => {} };

let chain: Chain;
let SEG: BuiltSegment[];
beforeAll(async () => {
  chain = await capture(2);
  SEG = chain.segments;
}, 60_000);

// A prefix no other journal test uses, so the files never share a database.
const { open: openJournal, cleanup } = journalKit("5");
afterEach(async () => { await cleanup(); });

type Seen = { method: string; path: string; protocol: string | undefined; status: number };

/**
 * One fake institution server for the whole opening: the session route, the
 * open route and the commit route of the editor-core kit, the last behind the
 * protocol check of a server without async signing (426 to "2", body unread).
 */
function institution() {
  const seen: Seen[] = [];
  const commits = server(R0);
  const answer = async (path: string, init: RequestInit): Promise<Response> => {
    const protocol = (init.headers as Record<string, string> | undefined)?.["ductus-protocol"];
    if (path === "/api/v1/me") return json(200, { journalScope: SCOPE, sessionTag: TAG });
    if (path.endsWith("/evidence/open")) {
      return json(200, {
        status: "opened", documentId: DOC, evidenceProfileId: PROFILE, currentRevision: R0,
        documentHash: chain.opened.documentHash, headSegmentHash: null, lastSequenceTo: 0,
        document: encodeBase64(chain.opened.document), receiptKeys: [trusted.key], submitted: false,
      });
    }
    if (path.endsWith("/evidence/commit")) {
      if (protocol !== "1") return json(426, { status: "upgrade_required" });
      return commits.fetchImpl(path, init);
    }
    return json(404, { status: "not_found" });
  };
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : String(input), ORIGIN);
    const response = await answer(url.pathname, init);
    seen.push({
      method: init.method ?? "GET",
      path: url.pathname,
      protocol: (init.headers as Record<string, string> | undefined)?.["ductus-protocol"],
      status: response.status,
    });
    return response;
  };
  return { seen, fetchImpl, commits };
}

/** The work page's opening: session, journal, open route, then the drain's first step. */
async function openWorkAsThePageDoes(net: ReturnType<typeof institution>, journal: AtomicDexieJournal) {
  const scope = await readJournalScope({ baseUrl: ORIGIN, transport: net.fetchImpl as typeof fetch });
  expect(scope.kind).toBe("scope");
  const deps = browserEvidenceSessionDeps({
    journal,
    documentId: DOC,
    assignmentId: ASSIGNMENT,
    current: () => true,
    fetchImpl: net.fetchImpl as FetchLike,
    source: source as unknown as BrowserEvidenceInput["source"],
  });
  const outcome = await deps.open();
  if (outcome.status !== "opened") throw new Error(`open: ${outcome.status}`);
  return deps.createRunner(outcome.work).step(DOC);
}

describe("SKP-8: the first commit of an opened work is not a 426", () => {
  it("the tab starts on protocol 1 without the build flag", () => {
    expect(tabCommitProtocol.version).toBe("1");
  });

  it("session, open, commit: no 426, the commit goes under 1 and the row reaches SYNCED", async () => {
    const journal = openJournal();
    await journal.startEvidence(DOC, chain.opened, UTC);
    await save(journal, SEG[0]!);
    const net = institution();

    expect(await openWorkAsThePageDoes(net, journal)).toMatchObject({ kind: "sent", state: "SYNCED", ackedRevision: R0 + 1 });

    expect(net.seen.map(({ status }) => status)).not.toContain(426);
    expect(net.seen.map(({ method, path, status }) => `${method} ${path.replace(/^.*(\/evidence\/)/, "$1")} ${status}`)).toEqual([
      "GET /api/v1/me 200",
      "POST /evidence/open 200",
      "POST /evidence/commit 200",
    ]);
    expect(net.seen.filter(({ path }) => path.endsWith("/evidence/commit")).map(({ protocol }) => protocol)).toEqual(["1"]);
    expect(net.commits.calls).toHaveLength(1);
  });

  it("the session is read once, before the open route and the commit, and never after them", async () => {
    const journal = openJournal();
    await journal.startEvidence(DOC, chain.opened, UTC);
    await save(journal, SEG[0]!);
    const net = institution();
    await openWorkAsThePageDoes(net, journal);

    const me = net.seen.flatMap(({ path }, at) => (path === "/api/v1/me" ? [at] : []));
    expect(me).toEqual([0]);
    expect(net.seen.filter(({ status }) => status === 401)).toEqual([]);
  });

  it("a second work opened in the same tab also sends its first commit under 1, with no 426", async () => {
    for (const _ of [1, 2]) {
      const journal = openJournal();
      await journal.startEvidence(DOC, chain.opened, UTC);
      await save(journal, SEG[0]!);
      const net = institution();
      expect(await openWorkAsThePageDoes(net, journal)).toMatchObject({ kind: "sent", state: "SYNCED" });
      expect(net.seen.map(({ status }) => status)).not.toContain(426);
      await cleanup();
    }
    expect(tabCommitProtocol.version).toBe("1");
  });
});
