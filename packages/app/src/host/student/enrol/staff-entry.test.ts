import { describe, expect, it } from "vitest";

import type { AccountKind } from "../../../../../../src/client/api.ts";
import { resolve, shellRole } from "../../../routes.ts";
import { offersStaffEnrol } from "./staff-entry.ts";

const ROLES: Record<AccountKind, boolean> = {
  student: false,
  teacher: true,
  institution_admin: true,
  operator: false,
  network_engineer: false,
  app_admin: false,
};

describe("IDN-17: who is offered the way to join a course", () => {
  it.each(Object.entries(ROLES))("%s alone: %s", (kind, offered) => {
    const account = kind as AccountKind;
    expect(offersStaffEnrol(shellRole(account), [account])).toBe(offered);
  });

  it("is never offered where the route would send the person away, nor to a student", () => {
    const kinds = Object.keys(ROLES) as AccountKind[];
    for (const first of kinds) for (const second of kinds) {
      const accounts = [first, second];
      const role = shellRole(first) ?? shellRole(second);
      const opens = resolve("/student/upis-u-kolegij", role, accounts).kind === "page";
      expect(offersStaffEnrol(role, accounts), accounts.join("+")).toBe(opens && !accounts.includes("student"));
    }
  });
});
