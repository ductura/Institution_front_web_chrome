import { guideMessages, type GuideSection } from "./messages.hr";

export type GuideGroup = { readonly id: "pages" | "faults" | "escalations"; readonly title: string; readonly sections: readonly GuideSection[] };

/** The three parts of the handbook in reading order; the sections of a part have unique ids. */
export function guideGroups(): readonly GuideGroup[] {
  return [
    { id: "pages", title: guideMessages.pagesTitle, sections: guideMessages.pages },
    { id: "faults", title: guideMessages.faultsTitle, sections: guideMessages.faults },
    { id: "escalations", title: guideMessages.escalationTitle, sections: guideMessages.escalations },
  ];
}
