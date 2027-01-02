import { expect, it } from "vitest";
import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import vectors from "./golden-bound.fixture.json" with { type: "json" };
import { buildReplayPlayer } from "./replay-player";
import { V4_START_JCS } from "./replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "./replay-steps";

// R-179. Synthetic V4 segments accepted by the server's isolated PostgreSQL tests
// tests/db/studio-accounts.integration.test.ts (six imported blocks) and
// server/http/ai-transfer/evidence-commit.pg.integration.test.ts (two distinct transfers).
// The server checks the bindings. These tests pin how the browser reads those bytes.
const cases = [
  ["import", 14, "66ffe2e09cd7bc5cbb09f5cc8f8853764861d9ee61e1999aa4dd6cf1244edc2b"],
  ["ai-transfer", 2, "441f8064fd435ae38572db0b66031e50cdf337f967ada67cfab13b1db484a5e3"],
] as const;

for (const [source, total, segmentHash] of cases) {
  const { segments, views } = vectors[source];
  const read = (bytes: string[]) => buildReplayPlayer({
    startDocument: V4_START_JCS,
    head: { segmentCount: source === "import" ? 1 : 2, segmentHash },
    segments: bytes, resumeDocuments: {},
  }, createBrowserReplayStepsV4());

  it(`replays every step of the bound ${source} record on two fresh readers`, async () => {
    const replay = async () => {
      const player = await read(segments.slice());
      if (!player.ok) throw new Error(player.reason);
      expect(player.end).toBe("complete");
      expect(player.total).toBe(total);
      expect(views).toHaveLength(total + 1);
      expect(player.entries).toHaveLength(total);
      for (let i = 0; i <= total; i++) {
        const document = player.documentAt(i);
        expect(await sha256WebCrypto(canonicalizeJcs(document))).toBe(views[i]);
        if (i === total) break;
        expect(player.documentBefore(i + 1)).toEqual(document);
        expect(player.entries[i]).toMatchObject({
          entry: "change", change: { index: i + 1, source, segment: source === "import" ? 0 : i },
        });
        // R-9: the change keeps the signed transfer id, and only an AI transfer has one.
        const signed = source === "import" ? undefined : JSON.parse(segments[i]!).events[0].aiTransferId;
        expect((player.entries[i] as { change: { aiTransferId?: string } }).change.aiTransferId).toBe(signed);
      }
      return player.entries;
    };
    expect(await replay()).toEqual(await replay());
  });

  it(`refuses a substituted ${source} binding in each pinned segment`, async () => {
    for (const [index, original] of segments.entries()) {
      const altered = segments.slice();
      const event = JSON.parse(original).events[0];
      const id = source === "import" ? event.importId : event.aiTransferId;
      altered[index] = original.replace(id, "00000000-0000-4000-8000-000000000001");
      expect(altered[index]).not.toBe(original);
      expect((await read(altered)).ok).toBe(false);
    }
  });
}
