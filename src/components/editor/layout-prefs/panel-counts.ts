// ED-38 (P2-7): counts beside the right panel's cards (prototype right.js `badge`).
// The comments card itself says how many of its comments are open in the text:
// not resolved and placed (a comment whose place was lost is not "here"). The
// right panel only listens; nothing is counted from a guess.
import { createContext, useContext, useEffect } from "react";

import { pluralHr } from "@/lib/i18n/hr";
import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

/** Given by the right panel; outside it a report goes nowhere. */
export const OpenCommentsReport = createContext<(count: number) => void>(() => undefined);

/** A comments card reports its open comments; leaving, it takes its count with it. */
export function useReportOpenComments(count: number): void {
  const report = useContext(OpenCommentsReport);
  useEffect(() => { report(count); }, [report, count]);
  useEffect(() => () => report(0), [report]);
}

export function openCommentsLabel(count: number): string {
  const { one, few, many } = t.openComments;
  return pluralHr(count, one, few, many).replace("{count}", String(count));
}

/**
 * ED-CIJELI plan step 7 (prototype right.js `badge`, `RP.radBadge`): the count beside the "Rad i predaja" tab, the
 * messages and requests the other side wrote after this person last looked. Reported by the card that reads them;
 * like the comments count, it leaves with the card.
 */
/** The groups whose tab count a card inside them reports: "work" the fresh messages, "review" the marks left for later (the Upute view of Pregled). */
export type CountedGroup = "work" | "review";

export const GroupCountReport = createContext<(group: CountedGroup, count: number) => void>(() => undefined);

export function useReportGroupCount(group: CountedGroup, count: number): void {
  const report = useContext(GroupCountReport);
  useEffect(() => { report(group, count); }, [report, group, count]);
  useEffect(() => () => report(group, 0), [report, group]);
}

export function freshLabel(count: number): string {
  return `${count} ${count === 1 ? "novo" : "novih"}`;
}

/** The `upute` badge: the marks left for later. They never stop the submission, so the label does not say so. */
export function placesLabel(count: number): string {
  return `${count} ${pluralHr(count, "mjesto", "mjesta", "mjesta")} za dopunu`;
}

/** ED-CIJELI §2.1 (prototype prune.js `ctxAlerts`): the alert row's line for what the mentor wrote after this person last looked. */
export function freshAlertLabel(count: number): string {
  return `${count} ${pluralHr(count, "nova poruka ili zahtjev", "nove poruke ili zahtjeva", "novih poruka ili zahtjeva")} od mentora`;
}
