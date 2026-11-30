// ED-133 (Codex P2 on #1312): the title page over the pages shows what a v4 work keeps for its cover
// (study, place, date), not the general values. Invented data.
import { describe, expect, it } from "vitest";

import { pagedCover } from "./PagedSheet";

const sheet = (cover: Record<string, string> | null, v4 = true) => ({
  schema: { topNodeType: { spec: { attrs: v4 ? { cover: { default: null } } : {} } } },
  state: { doc: { attrs: v4 ? { cover } : {} } },
}) as unknown as Parameters<typeof pagedCover>[0];

const NOW = new Date(2026, 10, 30);
const WORK = { title: "Izmišljeni naslov", unit: "Izmišljeni fakultet" };

describe("pagedCover", () => {
  it("takes the kept study, place and date of a v4 work", () => {
    const c = pagedCover(sheet({ study: "Izmišljeni studij", place: "Split", date: "lipanj 2027." }), WORK, NOW);
    expect(c).toMatchObject({ study: "Izmišljeni studij", place: "Split", date: "lipanj 2027.", title: "Izmišljeni naslov", unit: "Izmišljeni fakultet" });
  });

  it("keeps the general values for what is not kept", () => {
    const c = pagedCover(sheet({ study: "Izmišljeni studij" }), WORK, NOW);
    expect(c).toMatchObject({ study: "Izmišljeni studij", place: "Zagreb" });
    expect(c.date).not.toBe("");
  });

  it("uses the general values without a cover or on a sheet that cannot keep one", () => {
    const general = pagedCover(sheet(null), WORK, NOW);
    expect(general).toMatchObject({ study: "", place: "Zagreb" });
    expect(pagedCover(sheet(null, false), WORK, NOW)).toEqual(general);
  });
});
