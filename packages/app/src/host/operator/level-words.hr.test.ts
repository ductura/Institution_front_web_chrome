import { levelOfShare } from "@ductura/ui";
import { describe, expect, it } from "vitest";

import { infrastructureMessages } from "./infrastructure/messages.hr";
import { LEVEL_WORDS, levelWord, STATUS_WORDS, statusOf } from "./level-words.hr";

describe("operater: riječi stanja", () => {
  it("svako stanje ima svoju riječ, pa boja nikad ne stoji sama", () => {
    expect([10, 70, 85, 95].map((share) => levelWord(levelOfShare(share)))).toEqual(["U redu", "Srednje", "Visoko", "Kritično"]);
    expect(new Set(Object.values(LEVEL_WORDS)).size).toBe(4);
  });

  it("bez poznatog stanja nema riječi", () => {
    expect(levelWord(undefined)).toBeUndefined();
    expect(levelWord(levelOfShare(null))).toBeUndefined();
  });

  it("stanje provjere ima riječ i znak: radi, ne radi ili se ne zna", () => {
    expect((["ok", "nedostupno", "nije_konfigurirano", "nije_provjereno"] as const).map(statusOf)).toEqual(["ok", "down", "unknown", "unknown"]);
    expect(Object.values(STATUS_WORDS)).toEqual(["Radi", "Nedostupno", "Nije postavljeno", "Nije provjereno"]);
  });

  it("ploča „Infrastruktura” koristi iste riječi", () => {
    expect(infrastructureMessages.level).toBe(LEVEL_WORDS);
    expect(infrastructureMessages.state).toBe(STATUS_WORDS);
  });
});
