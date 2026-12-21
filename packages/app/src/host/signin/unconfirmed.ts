import { accountsOf, type SessionRead } from "../../../../../src/client/api";

/**
 * ARH-B1a (plan ARHITEKTURA-ULOGA, O5): a person signed in through AAI@EduHr with
 * no role at the institution is "nepotvrđen". Today the server answers such a
 * session 403 (noRole); after ARH-B1b it answers 200 with empty `roles`. Both
 * show the same screen: the enrolment code for a student, the wait for a teacher.
 * ARH-B2: the operator and the application administrator have no role there either, but are no one to confirm.
 */
export function isUnconfirmed(read: SessionRead): boolean {
  if (read.kind === "unavailable") return read.noRole === true;
  return read.kind === "signedIn" && accountsOf(read.session).length === 0;
}
