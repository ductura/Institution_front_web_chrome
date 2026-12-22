"use client";

import { uiMessagesHr } from "@ductura/ui";
import { useSearchParams } from "next/navigation";

import { GUIDE_AGAIN } from "../../../../../../src/components/shell/nav.ts";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr.ts";
import { Tour, type TourAnchor } from "../../shared/tour/Tour";
import { bellLabels } from "../../shell/notifications/text";
import { homeText as t } from "./messages.hr";
import { useOnce } from "./stored";

/** Where each step points in the rail; the steps follow t.desk.introSteps one for one. */
const ANCHORS: readonly TourAnchor[] = [
  { path: "/student/moji-zadaci" },
  { path: "/student/moji-kolegiji" },
  { path: "/student/moji-radovi" },
  { path: "/student/nastavi-pisati" },
  { label: bellLabels.button },
  { label: uiMessagesHr.sideShell.rail.more },
];

const RAIL = `nav[aria-label="${messagesHr.shell.workNav}"]`;

const TEXT = {
  label: t.desk.introLabel, step: t.desk.introStep, skip: t.desk.introSkip, back: t.desk.introBack, next: t.desk.introNext, done: t.desk.introDone,
};

/**
 * Daniel 5. 12.: on the first visit the page dims and each place of the rail is lit in turn, with a bubble beside
 * it (the shared tour, STE-NOV-4). Any close is remembered, so it never opens again; "Ponovi vodič" (in "Ostalo"
 * and among the help links of the rail's foot) shows it once more.
 */
export function Guide() {
  const [show, dismiss] = useOnce("intro", GUIDE_AGAIN, useSearchParams()?.get(GUIDE_AGAIN));
  return <Tour show={show} onClose={dismiss} steps={t.desk.introSteps} anchors={ANCHORS} within={RAIL} text={TEXT} />;
}
