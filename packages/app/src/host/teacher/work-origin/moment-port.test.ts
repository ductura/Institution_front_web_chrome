import { describe, expect, it } from "vitest";

import { momentQuestionsOf } from "../../shared/moment-questions/questions";
import type { N10Port } from "../n10/model";
import { momentPortOf } from "./moment-port";

const span = (day: number) => ({ from: `2026-11-0${day}T09:00:00.000Z`, to: `2026-11-0${day}T09:01:00.000Z` });
const summary = {
  sessions: { count: 0, items: [] },
  pastes: { listedAboveCharacters: 200, smallerCount: 0, listed: [{ at: span(4), characters: 300 }, { at: span(2), characters: 900 }] },
  gaps: { items: [{ previousEndedAt: "2026-11-03T09:00:00.000Z", nextStartedAt: "2026-11-03T10:00:00.000Z" }] },
  recordState: "has_gaps",
};
const port = (details: unknown) => momentPortOf({
  summary: async () => ({ kind: "ok", summary }),
  details: async () => details,
} as unknown as Pick<N10Port, "summary" | "details">);

describe("moments of a work from its record", () => {
  it("gives the questions the pastes and transfers of the summary and its details", async () => {
    const details = { activeEditingMinutes: 1, keyEvents: [{ kind: "ai-transfer", at: span(5) }, { kind: "import", at: span(1) }] };
    const moments = await port({ kind: "ok", details }).moments("d");
    expect(momentQuestionsOf(moments!).map((q) => q.at.slice(8, 10))).toEqual(["01", "02", "04", "05"]);
  });

  it("gives no shorter list when a part of the record was not read", async () => {
    expect(await port({ kind: "unavailable" }).moments("d")).toBeNull();
  });
});
