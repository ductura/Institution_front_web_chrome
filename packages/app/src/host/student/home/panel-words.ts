// IDN-16 step 3: the words of the chosen task and its sheet. Croatian is the default of the context, so the other
// places that show a sheet stay as they are; only "Moji zadaci" gives it the language of the interface.
import { createContext, useContext } from "react";
import { hrCount } from "@ductura/ui";

import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { skicaText } from "../skica/messages.hr";
import { pastDateTime, shortDate, shortDateTime, weekdayOf, wholeNumber } from "./format";
import { homeText as t } from "./messages.hr";

const m = t.mz;

export const panelHr = {
  actions: m.actions, revise: t.revise, actionFor: m.actionFor,
  stamp: m.stamp, afterDeadline: m.afterDeadline, noDue: m.noDue, revisionNote: t.revisionState.toLowerCase(),
  passed: m.passed, timeLeftHours: t.timeLeftHours, left: m.left, due: m.due,
  returned: m.returned, lastWriting: m.lastWriting, stateUnknown: t.stateUnknown, received: m.received, receipt: m.receipt,
  noticeTitle: m.noticeTitle, noticeNote: m.noticeNote, notStarted: m.notStarted, continueMeta: t.continueMeta,
  wordsOnly: m.wordsOnly, wordsMax: m.wordsMax, wordsMin: m.wordsMin,
  steps: m.steps, doneEditing: m.doneEditing, noSteps: m.noSteps, addSteps: m.addSteps, editSteps: m.editSteps,
  planTemporary: t.plan.temporary, saveSteps: "Ponovno spremi korake",
  facts: m.facts, ai: m.ai, range: m.range, comments: m.comments,
  aboutSubmission: m.aboutSubmission, instructions: m.instructions,
  detailsLoading: t.detailsLoading, detailsNone: t.detailsNone, detailsUnavailable: t.detailsUnavailable, retry: t.retry,
  openInstructions: t.desk.openInstructions, instructionsFor: t.desk.instructionsFor, moreAbout: t.desk.moreAbout, lessAbout: t.desk.lessAbout,
  previousReceipt: t.previousReceipt, lastParagraphs: "Zadnji odlomci rada", coverPage: "Naslovnica",
  draftCourse: m.draftCourse, draftNoDue: m.draftNoDue, deviceOnly: m.deviceOnly,
  teacher: m.teacher, noticeSheet: m.noticeSheet,
  skica: {
    untitled: skicaText.untitled, edited: skicaText.edited, remove: skicaText.remove, removeName: skicaText.removeName,
    confirmTitle: skicaText.confirmTitle, confirmBody: skicaText.confirmBody, confirmYes: skicaText.confirmYes, cancel: skicaText.cancel,
  },
  /** "3 dana" */
  days: (n: number) => hrCount(n, t.dayForms),
  /** The noun alone, after a count that is shown beside it. */
  wordNoun: (n: number) => hrCount(n, t.wordForms).replace(/^\S+\s/u, ""),
  number: wholeNumber,
  /** The full date and time; Croatian follows the chosen regional format. */
  moment: (at: Parameters<Stamp["dateTime"]>[0], stamp: Stamp = DEFAULT_STAMP) => stamp.dateTime(at),
  short: shortDateTime,
  shortDay: shortDate,
  past: pastDateTime,
  weekday: (iso: string): string | undefined => weekdayOf(iso)?.full,
  /** Under the author on a cover page; `month` is 1 to 12. */
  coverMonth: (month: number, year: string) => `${m.months[month - 1]!.toLowerCase()} ${year}.`,
};

type Widen<T> = T extends string ? string
  : T extends (...args: infer A) => infer R ? (...args: A) => R
  : { readonly [K in keyof T]: Widen<T[K]> };

export type PanelWords = Widen<typeof panelHr>;

export const PanelWordsContext = createContext<PanelWords>(panelHr);
export const usePanelWords = () => useContext(PanelWordsContext);
