import { describe, expect, it } from "vitest";

import contracts from "../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { cataloguesFor } from "../../i18n/catalogue";
import { operatorLogMessages } from "./operator-log/messages.hr";
import { kindKey, kindName, kindOptions, OTHER_KIND } from "./kind-names";

/**
 * ARH-S9d: the kinds the server knows and the contract here does not list yet, copied by hand from ductura/Institution_server.
 * This is their only list in the web. When the extract brings them, `contractKinds` below covers them and they leave this list.
 */
const SERVER_ONLY = {
  // claude/arh-s9d-dijeljene-rute @ 608fc4c6, server/database/admin-action-log/index.ts, UNPUBLISHED.
  admin: [
    "roster_import_confirmed", "tool_repair_completed", "mentorship_transferred", "teacher_import_confirmed",
    "institution_announcement_sent", "person_offboarded", "role_expiry_set", "role_expiry_cleared",
    "thesis_stage_changed", "thesis_form_changed", "problem_report_status_changed", "institution_setting_changed",
    "course_group_created", "course_group_teacher_assigned", "mentor_substitution_ended", "course_setting_changed",
  ],
  // claude/arh-s9d-potpun-trag @ f8f620af, db/main/migrations/20261227260000_operator_action_sources.sql, identity.operator_action_rows.
  operator: ["institution_branding", "infrastructure_permission", "app_state"],
};

type Node = { anyOf?: Node[]; const?: string; properties?: Record<string, Node>; items?: Node };
/** The kinds the contract extract lists for the `action` of an entry, over every form of the answer. */
function contractKinds(id: "institution.admin-actions.get" | "institution.operator-actions.get" | "ops.action-log.get"): string[] {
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
    const admin = contractKinds("institution.admin-actions.get");
    const operator = contractKinds("institution.operator-actions.get");
    expect(admin).toContain("role_confirmed");
    expect(operator).toContain("first_admin");
    expect(named(adminActionKinds)).toEqual([...new Set([...admin, ...SERVER_ONLY.admin])].sort());
    expect(named(operatorActionKinds)).toEqual([...new Set([...operator, ...SERVER_ONLY.operator])].sort());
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
