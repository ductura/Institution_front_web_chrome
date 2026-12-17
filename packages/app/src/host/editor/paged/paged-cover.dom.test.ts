// ED-133 (Codex P2 on #1312): the title page over the pages shows what a v4 work keeps for its cover
// (study, place, date), not the general values. Invented data.
import { describe, expect, it } from "vitest";

import { pagedCover, reflowsOnPhone } from "./PagedSheet";

describe("reflowsOnPhone", () => {
  it("reflows the text without pages up to the phone width and keeps the pages above it", () => {
    expect(reflowsOnPhone(400)).toBe(true);
    expect(reflowsOnPhone(640)).toBe(true);
    expect(reflowsOnPhone(641)).toBe(false);
    expect(reflowsOnPhone(1440)).toBe(false);
    expect(reflowsOnPhone(0)).toBe(false);
  });
});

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

  it("keeps the current month without assuming a city or university", () => {
    const c = pagedCover(sheet({ study: "Izmišljeni studij" }), WORK, NOW);
    expect(c).toMatchObject({ study: "Izmišljeni studij", place: "", university: "", unit: WORK.unit, date: "studeni 2026." });
  });

  it("uses the general values without a cover or on a sheet that cannot keep one", () => {
    const general = pagedCover(sheet(null), WORK, NOW);
    expect(general).toMatchObject({ study: "", place: "", university: "", unit: WORK.unit });
    expect(pagedCover(sheet(null), {}, NOW)).toMatchObject({ place: "", university: "", unit: "" });
    expect(pagedCover(sheet(null, false), WORK, NOW)).toEqual(general);
  });
});
