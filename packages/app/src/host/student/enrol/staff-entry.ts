import type { AccountKind } from "../../../../../../src/client/api.ts";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";
import { resolve } from "../../../routes.ts";

/** IDN-17: the quiet way to join a course as a student, offered to staff exactly when the route opens to them. */
export function offersStaffEnrol(role: ShellRole | null, accounts: readonly AccountKind[]): boolean {
  return !accounts.includes("student") && resolve("/student/upis-u-kolegij", role, accounts).kind === "page";
}
