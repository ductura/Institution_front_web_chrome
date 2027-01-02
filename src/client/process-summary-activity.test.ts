// PL-3R03. Accept the optional answer before enabling requests for a particular replay.
import { describe, expect, it } from "vitest";

import { acceptedByExtract, responseMatches } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";
import vectors from "./migration-contract-vectors.generated.json";

const ROUTE = "projection.process-summary-details.post";
const summary = (vectors as unknown as { route: string; name: string; response: { body: Record<string, unknown> } }[])
  .find((v) => v.route === ROUTE && v.name === "summary")!.response.body;
const range = { firstIndex: 0, lastIndex: 1 };
const parts = [
  { firstIndex: 0, lastIndex: 0, activeMinutes: 0 },
  { firstIndex: 1, lastIndex: 1, activeMinutes: 4 },
];
const activity = {
  segmentHash: "ab".repeat(32),
  segmentCount: 2,
  sessions: [{ ...range, activeMinutes: 4, parts }],
} satisfies NonNullable<MigrationOperations[typeof ROUTE]["success"]["body"]["replayActivity"]>;
const takes = (replayActivity: unknown) => responseMatches(ROUTE, 200, { ...summary, replayActivity }, 1);

describe("replay activity in the process summary", () => {
  it("accepts old summaries, split sessions, zero minutes and unavailable minutes", () => {
    expect(responseMatches(ROUTE, 200, summary, 1)).toBe(true);
    expect(takes(activity)).toBe(true);
    expect(takes({ ...activity, sessions: [{ ...range, activeMinutes: 0 }] })).toBe(true);
    expect(takes({ ...activity, sessions: [range] })).toBe(true);
  });

  it("keeps the answer closed and checks the head and nested ranges", () => {
    for (const bad of [
      null,
      { ...activity, segmentHash: "ab" },
      { ...activity, segmentCount: 0 },
      { ...activity, sessions: [] },
      { ...activity, sessions: [{ ...range, activeMinutes: -1 }] },
      { ...activity, sessions: [{ ...range, parts: [parts[0]] }] },
      { ...activity, sessions: [{ ...range, parts: [parts[0], { firstIndex: 1, lastIndex: 1 }] }] },
      { ...activity, sessions: [{ ...range, sessionId: "private" }] },
    ]) expect(takes(bad), JSON.stringify(bad)).toBe(false);
  });

  it("does not accept activity as a request field", () => {
    const body = { documentId: "document" };
    expect(acceptedByExtract(ROUTE, { body })).toBe(true);
    expect(acceptedByExtract(ROUTE, { body: { ...body, replayActivity: activity } })).toBe(false);
  });
});
