// ED-POB-23: the copied abstract limits are the ones of Lekta's verified profiles.
import { describe, expect, it } from "vitest";

import profiles from "../../../../../lekta/data/profiles/verified-profiles-heavy.json";
import { abstractMaxOf } from "./abstract-limits";

describe("abstractMaxOf", () => {
  it("gives every verified profile the limits its rules set", () => {
    for (const [id, { rules }] of Object.entries(profiles as unknown as Record<string, { rules: Record<string, number | null | undefined> }>)) {
      const hr = rules.abstractMaxWordsHr ?? rules.abstractMaxWords ?? null;
      const en = "abstractMaxWordsEn" in rules ? rules.abstractMaxWordsEn ?? null : rules.abstractMaxWords ?? null;
      expect(abstractMaxOf(id), id).toEqual(hr === null && en === null ? null : { hr, en });
    }
  });

  it("knows nothing of an unknown profile", () => {
    expect(abstractMaxOf("izmisljeni-profil")).toBeNull();
  });
});
