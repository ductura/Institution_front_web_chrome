import { describe, expect, it } from "vitest";

import contracts from "../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { cataloguesFor } from "../../i18n/catalogue";
import { operatorLogMessages } from "./operator-log/messages.hr";
import { kindKey, kindName, kindOptions, OTHER_KIND } from "./kind-names";

type Node = { anyOf?: Node[]; const?: string; properties?: Record<string, Node>; items?: Node };
/** The kinds the contract extract lists for the `action` of an entry, over every form of the answer. */
function contractKinds(id: "institution.admin-actions-second.page.get" | "institution.operator-actions-second.get" | "ops.action-log.get"): string[] {
  const schema = contracts[id].responses["200"].content["application/json"].schema as unknown as Node;
  const kinds = (schema.anyOf ?? [schema]).flatMap((form) => {
    const action = form.properties?.entries?.items?.properties?.action;
    return (action?.anyOf ?? []).flatMap((value) => value.const ?? []);
  });
  return [...new Set(kinds)];
}
const named = (names: object) => Object.keys(names).filter((key) => key !== OTHER_KIND).sort();

describe("names of the kinds of action (ARH-S9d)", () => {
  it.each(["hr", "en"] as const)("%s: every kind of the server has a name, and no name is left without a kind", (locale) => {
    const { adminActionKinds, operatorActionKinds } = cataloguesFor(locale).app;
    const admin = contractKinds("institution.admin-actions-second.page.get");
    const operator = contractKinds("institution.operator-actions-second.get");
    expect(admin).toContain("roster_import_confirmed");
    expect(operator).toContain("app_state");
    expect(named(adminActionKinds)).toEqual([...admin].sort());
    expect(named(operatorActionKinds)).toEqual([...operator].sort());
  });

  it("the operator's log of the system names every kind of its contract", () => {
    const kinds = contractKinds("ops.action-log.get");
    expect(kinds).toContain("login_succeeded");
    expect(named(operatorLogMessages.actions)).toEqual([...kinds].sort());
  });

  it.each(["hr", "en"] as const)("%s: names differ from one another, and an unknown kind has the general name, not its key", (locale) => {
    const { adminActionKinds, operatorActionKinds } = cataloguesFor(locale).app;
    for (const names of [adminActionKinds, operatorActionKinds]) {
      expect(new Set(Object.values(names)).size).toBe(Object.keys(names).length);
      for (const unknown of ["brand_new_kind", "constructor", "to_string"]) {
        expect(kindKey(names, unknown)).toBe(OTHER_KIND);
        expect(kindName(names, unknown)).toBe(names.other);
      }
    }
  });

  it("the filter offers the kinds of the loaded rows and the chosen one, nothing else", () => {
    const names = { a: "A", b: "B", c: "C", other: "Druga" };
    expect(kindOptions(names, [{ actionKey: "c" }, { actionKey: "a" }, { actionKey: "c" }], "").map((o) => o.value)).toEqual(["a", "c"]);
    expect(kindOptions(names, [{ actionKey: "other" }], "b").map((o) => o.label)).toEqual(["B", "Druga"]);
  });
});
