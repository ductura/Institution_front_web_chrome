"use client";

import { PageFrame } from "@ductura/ui";
import { useCallback, useState } from "react";

import { appHref, homeHref } from "../../../../../../src/components/index";
import { navLabel, useLocale } from "../../../i18n";
import { useHost } from "../../context";
import { DeniedState } from "../../states/States";
import IsvuGradesPage from "./IsvuGradesPage";
import { isvuGradesMessages as m } from "./messages.hr";

/**
 * NF-N-ISVU-OCJ-WEB: route of the trial grade export. The host checks the role (teacher); the course is the path's segment.
 * A 403 of the contract shows the shared "no access" state (its own h1) instead of the page.
 */
export default function IsvuGradesRoute({ courseId }: { courseId: string }) {
  const { base, page, role } = useHost();
  const value = useLocale();
  const label = navLabel(page, role, value);
  const [denied, setDenied] = useState(false);
  const onForbidden = useCallback(() => setDenied(true), []);
  if (denied) {
    const access = value.t.access;
    return (
      <section className="page" data-role={role ?? undefined} data-course={courseId}>
        <DeniedState title={access.deniedTitle} backLabel={access.backToOwn} backHref={appHref(base, homeHref(role))} />
      </section>
    );
  }
  return (
    <section className="page" data-role={role ?? undefined} data-course={courseId}>
      <PageFrame title={label} back={{ href: appHref(base, `/nastavnik/moji-kolegiji/${encodeURIComponent(courseId)}`), label: m.backToCourse }}>
        <IsvuGradesPage courseId={courseId} onForbidden={onForbidden} />
      </PageFrame>
    </section>
  );
}
