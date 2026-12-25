// VR-2a (Ductus#2104, T8): the web takes `sessionRestores` before the server sends it. The answer is checked
// exactly, so a client that did not know the field would lose the whole summary. Contract vector only.
import { describe, expect, it } from "vitest";

import { responseMatches } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

const ROUTE = "projection.process-summary-details.post";
const summary = (vectors as unknown as { route: string; name: string; response: { body: Record<string, unknown> } }[])
  .find((v) => v.route === ROUTE && v.name === "summary")!.response.body;
const span = { from: "2026-10-12T08:03:00.000Z", to: "2026-10-12T08:09:00.000Z" };
const takes = (extra: Record<string, unknown>) => responseMatches(ROUTE, 200, { ...summary, ...extra }, 1);

describe("the restores of the sessions in the process summary", () => {
  it("takes the answer of a server without the field", () => {
    expect(takes({})).toBe(true);
  });

  it("takes restores, none, and restores that could not be read", () => {
    expect(takes({ sessionRestores: [{ ...span, restored: true }, { ...span, restored: false }] })).toBe(true);
    expect(takes({ sessionRestores: [] })).toBe(true);
    expect(takes({ sessionRestores: null })).toBe(true);
  });

  it("refuses any other shape, and still any other field", () => {
    for (const bad of [{}, false, [{ ...span }], [{ ...span, restored: 1 }], [{ ...span, restored: true, revision: 2 }], [{ restored: true }], [{ ...span, from: "jučer", restored: true }]]) {
      expect(takes({ sessionRestores: bad }), JSON.stringify(bad)).toBe(false);
    }
    expect(takes({ sessionRestored: [] })).toBe(false);
  });
});
