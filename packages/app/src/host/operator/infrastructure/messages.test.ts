import { describe, expect, it } from "vitest";

import { infrastructureMessages } from "./messages.hr";

describe("infrastruktura: poruka o odbijenom pristupu", () => {
  it("kaže da dopuštenje dodjeljuje operater platforme, a ne administrator ustanove (migracija 20261221910000)", () => {
    expect(infrastructureMessages.denied).toContain("operater platforme");
    expect(infrastructureMessages.denied).not.toMatch(/administrator/i);
  });
});
