import { describe, expect, it } from "vitest";
import { personLabels } from "./person-labels";

describe("personLabels", () => {
  it("adds the detail only to a name that two people share", () => {
    const labels = personLabels([
      { key: "1", name: "Ana Kos", detail: "S1" },
      { key: "2", name: "Ana Kos", detail: "S2" },
      { key: "3", name: "Iva Bek", detail: "S1" },
    ]);
    expect([...labels.values()]).toEqual(["Ana Kos (S1)", "Ana Kos (S2)", "Iva Bek"]);
  });

  it("does not count one person listed twice as two, and leaves a name with no detail plain", () => {
    expect([...personLabels([{ key: "1", name: "Ana Kos", detail: "S1" }, { key: "1", name: "Ana Kos", detail: "S1" }]).values()]).toEqual(["Ana Kos"]);
    expect(personLabels([{ key: "1", name: "Ana Kos", detail: null }, { key: "2", name: "Ana Kos", detail: "S2" }]).get("1")).toBe("Ana Kos");
  });
});
