"use client";

import { uiMessagesHr } from "@ductura/ui";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { GUIDE_AGAIN } from "../../../../../../src/components/shell/nav.ts";
import { introLevel, introStep, rememberIntroLevel, rememberIntroStep, type IntroLevel } from "../../../../../../src/lib/intro-memory.ts";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr.ts";
import { Tour, type TourAnchor } from "../../shared/tour/Tour";
import { bellLabels } from "../../shell/notifications/text";
import { shellScope } from "../../shell-session";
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

/** EF-237: the steps of "Samo osnovno", by their place in the list above: the tasks, the writing and the rest. */
const BASIC: readonly number[] = [0, 3, 5];

const RAIL = `nav[aria-label="${messagesHr.shell.workNav}"]`;

const TEXT = {
  label: t.desk.introLabel, step: t.desk.introStep, skip: t.desk.introSkip, back: t.desk.introBack, next: t.desk.introNext, done: t.desk.introDone,
};

/**
 * Daniel 5. 12.: on the first visit the page dims and each place of the rail is lit in turn, with a bubble beside
 * it (the shared tour, STE-NOV-4). Any close is remembered, so it does not open by itself again; "Ponovi vodič"
 * (in "Ostalo" and among the help links of the rail's foot) shows it once more, from the step it was skipped at
 * (EF-219). The first step asks how much help the student wants (EF-237); the editor's tour follows that too.
 */
export function Guide() {
  const [show, dismiss] = useOnce("intro", GUIDE_AGAIN, useSearchParams()?.get(GUIDE_AGAIN));
  const [level, setLevel] = useState<IntroLevel>(() => introLevel(shellScope()));
  const [steps, anchors] = useMemo(() => {
    const keep = <T,>(list: readonly T[]) => (level === "all" ? list : list.filter((_, n) => BASIC.includes(n)));
    return [keep(t.desk.introSteps), keep(ANCHORS)] as const;
  }, [level]);
  const close = (finished: boolean, title: string) => {
    rememberIntroStep(shellScope(), "student", finished ? null : title);
    dismiss();
  };
  const choice = {
    label: t.desk.introLevel,
    options: [{ id: "all", label: t.desk.introLevelAll }, { id: "basic", label: t.desk.introLevelBasic }],
    value: level,
    onChange: (id: string) => { rememberIntroLevel(shellScope(), id as IntroLevel); setLevel(id as IntroLevel); },
  };
  return <Tour show={show} onClose={close} resume={() => introStep(shellScope(), "student")} choice={choice} steps={steps} anchors={anchors} within={RAIL} text={TEXT} />;
}
