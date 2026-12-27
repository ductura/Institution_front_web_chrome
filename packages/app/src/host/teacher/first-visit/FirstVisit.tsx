"use client";

import { uiMessagesHr } from "@ductura/ui";
import { useSearchParams } from "next/navigation";

import { GUIDE_AGAIN } from "../../../../../../src/components/shell/nav.ts";
import { introStep, rememberIntroStep } from "../../../../../../src/lib/intro-memory.ts";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr.ts";
import { shellScope } from "../../shell-session";
import { useOnce } from "../../student/home/stored";
import { Tour, type TourAnchor } from "../../shared/tour/Tour";
import { bellLabels } from "../../shell/notifications/text";
import { firstVisitText as t } from "./messages.hr";

export type FirstVisitRole = "teacher" | "admin";

/** Where each step points in the rail; the steps follow `firstVisitText[role]` one for one. */
export const ANCHORS: Readonly<Record<FirstVisitRole, readonly TourAnchor[]>> = {
  teacher: [
    { path: "/nastavnik/moji-kolegiji" },
    { path: "/nastavnik/brz-put" },
    { path: "/nastavnik/radovi-uz-mentora" },
    { path: "/nastavnik/zbirni-pregled" },
    { path: "/nastavnik/kalendar" },
    { label: bellLabels.button },
  ],
  admin: [
    { path: "/ustanova/pregled" },
    { path: "/ustanova/korisnici" },
    { path: "/ustanova/kolegiji" },
    { path: "/ustanova/pravila-fakulteta" },
    { label: bellLabels.button },
    { label: uiMessagesHr.sideShell.rail.more },
  ],
};

const RAIL = `nav[aria-label="${messagesHr.shell.workNav}"]`;

/**
 * ZAJ-2: the same first-visit tour as the student's (shared Tour, STE-NOV-4), with the teacher's or the
 * administrator's places. Each role remembers its own close ("intro-teacher", "intro-admin"), so it never opens
 * again by itself; `?vodic=1` on any page shows it once more ("Ponovi vodič" in the rail's foot), from the step it
 * was skipped at (EF-219).
 */
export function FirstVisit({ role }: { readonly role: FirstVisitRole }) {
  const [show, dismiss] = useOnce(`intro-${role}`, GUIDE_AGAIN, useSearchParams()?.get(GUIDE_AGAIN));
  const close = (finished: boolean, title: string) => {
    rememberIntroStep(shellScope(), role, finished ? null : title);
    dismiss();
  };
  return <Tour show={show} onClose={close} resume={() => introStep(shellScope(), role)} steps={t[role]} anchors={ANCHORS[role]} within={RAIL} text={t.text} />;
}
