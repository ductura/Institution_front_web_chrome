// DIZ S-02/S-04/S-05 (Z7, R8, KU4): 403 on a student read is not a read error. The heading and the way back,
// nothing else. Daniel 5. 12.: the way back leads to Moji kolegiji (E-3), the place where every course
// and task starts; only Moji kolegiji itself leads home, so the link never points at the page it is on.
import { createElement as h } from "react";

import { appHref } from "../../../../../../src/components/shell/nav";
import { messagesHr } from "../../../../../../locales/hr.ts";
import { DeniedState } from "../../states/States";
import { studentHostHr } from "../i18n/messages.hr";

export const COURSES = "/student/moji-kolegiji";

/** The way back from a 403: to Moji kolegiji, or home when the page that refused is Moji kolegiji. */
export function deniedBack(base: string, here?: string): { readonly label: string; readonly href: string } {
  return here === COURSES
    ? { label: messagesHr.access.backToOwn, href: appHref(base, "/student/moji-zadaci") }
    : { label: studentHostHr.student.backFromForbidden, href: appHref(base, COURSES) };
}

export function StudentDenied({ base, here }: { base: string; here?: string }) {
  const back = deniedBack(base, here);
  return h(DeniedState, { title: messagesHr.access.deniedTitle, backLabel: back.label, backHref: back.href });
}
