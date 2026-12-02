import { messagesFor as interfaceMessagesFor } from "../../../../src/components/i18n/locale.ts";
import type { Messages as InterfaceMessages } from "../../../../locales/hr.ts";
import { messagesFor as workMessagesFor } from "../../../../src/lib/i18n/locale.ts";
import type { Messages as WorkMessages } from "../../../../src/lib/i18n/messages.hr.ts";
import { uiMessagesFor, type UiLocale, type UiMessages } from "@ductura/ui";

import { consultHr } from "../host/editor/work/consult/messages.hr";
import { homeAssignmentsHr } from "../host/student/home/messages.hr";
import { publishedExerciseRubricHr } from "../host/student/rubric/messages.hr";
import { exercisePublicationHr } from "../host/teacher/work/rubric/messages.hr";
import { messagesHr as institutionHr } from "../host/institution/messages.hr";
import { noticeReadText } from "../host/student/notice/messages.hr";
import { teacherAiLabels } from "../host/teacher/work/ai-attachments/messages.hr";
import { teacherWorkMessages } from "../host/teacher/work/messages.hr";
import { hostText } from "../text";
import {
  accessDeniedEn, exercisePublicationEn, exerciseRubricDefaultsEn, homeAssignmentsEn, hostTextEn, institutionEn, noticeReadEn,
  pageLabelsEn, profileEn, publishedExerciseRubricEn, teacherAiLabelsEn, teacherWorkEn,
} from "./messages.en";
import { accessDeniedHr, pageLabelsHr, profileHr } from "./messages.hr";

/**
 * Every text table of the app's own screens, by section. The Croatian
 * sections stay next to their screens; the English ones are in
 * `./messages.en.ts`.
 */
export const appMessagesHr = {
  host: hostText,
  accessDenied: accessDeniedHr,
  profile: profileHr,
  pages: pageLabelsHr,
  institution: institutionHr,
  noticeRead: noticeReadText,
  teacherAi: teacherAiLabels,
  teacherWork: teacherWorkMessages,
  exercisePublication: exercisePublicationHr,
  publishedExerciseRubric: publishedExerciseRubricHr,
  homeAssignments: homeAssignmentsHr,
  exerciseRubricDefaults: { names: consultHr.criteria.names, assessments: consultHr.criteria.assessments },
};

export const appMessagesEn = {
  host: hostTextEn,
  accessDenied: accessDeniedEn,
  profile: profileEn,
  pages: pageLabelsEn,
  institution: institutionEn,
  noticeRead: noticeReadEn,
  teacherAi: teacherAiLabelsEn,
  teacherWork: teacherWorkEn,
  exercisePublication: exercisePublicationEn,
  publishedExerciseRubric: publishedExerciseRubricEn,
  homeAssignments: homeAssignmentsEn,
  exerciseRubricDefaults: exerciseRubricDefaultsEn,
};

export type AppMessages = typeof appMessagesHr;

/** All texts of one language: the interface catalogue (locales/), the work catalogue (src/lib), the UI package and the app. */
export type Catalogues = {
  readonly t: InterfaceMessages;
  readonly work: WorkMessages;
  readonly ui: UiMessages;
  readonly app: AppMessages;
};

export function cataloguesFor(locale: UiLocale): Catalogues {
  return {
    t: interfaceMessagesFor(locale),
    work: workMessagesFor(locale),
    ui: uiMessagesFor(locale),
    app: locale === "en" ? (appMessagesEn as unknown as AppMessages) : appMessagesHr,
  };
}
