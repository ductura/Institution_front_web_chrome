"use client";

// ED-RAD-POPIS: "Predaja rada" of the Rad tab as one row (it was a link block of the top bar's module). The row stays the
// link to the submission steps (with the base the app is served under, ED-81) and a plain click opens the editor's
// submission dialog when the page holds one; without a network the row is disabled and says why; nothing on a read only
// work. The count is the same one the Provjera tab shows; the name read aloud carries it whole (PR-1, P-17).
import type { MouseEvent } from "react";

import { useOnline } from "../../../../../../../src/client/online-status.ts";
import { requestSubmitDialog } from "../../../../../../../src/components/editor/commands/submit-dialog-event.ts";
import { OglIcon } from "../../../../../../../src/components/editor/ogl-dialog/parts.tsx";
import { beforeCountText } from "../../../../../../../src/components/editor/submission-rehearsal/declaration-gate.ts";
import { appHref } from "../../../../../../../src/components/shell/nav.ts";
import { messagesHr as t } from "../../../../../../../src/lib/i18n/messages.hr.ts";
import styles from "./Review.module.css";
import { WorkRow } from "./WorkRow";

export type SubmitRowProps = {
  assignmentId: string;
  base?: string;
  readOnly?: boolean;
  inert?: boolean;
  /** The number of things to look at before submitting (null while unknown). */
  useBeforeCount?: () => number | null;
  /** What the row says under its name after the deadline (null: nothing). */
  useLate?: () => string | null;
  /** Called with the submission steps' address when the page holds no submission dialog. */
  onNavigate: (href: string) => void;
};

const noCount = (): number | null => null;
const notLate = (): string | null => null;

export function SubmitRow({ assignmentId, base = "", readOnly = false, inert = false, useBeforeCount = noCount, useLate = notLate, onNavigate }: SubmitRowProps) {
  const online = useOnline();
  const before = useBeforeCount();
  const late = useLate();
  if (readOnly) return null;
  const whole = t.workspace.submitWork;
  const things = before !== null && before > 0 ? beforeCountText(before) : null;
  if (!online || inert) {
    return (
      <section aria-label={whole}>
        <WorkRow icon="Send" title={whole} meta={online ? things : t.workspace.submitOffline} disabled={!online} aria-disabled={inert || !online ? true : undefined} />
      </section>
    );
  }
  const href = appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`);
  const open = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (!requestSubmitDialog()) onNavigate(href);
  };
  const name = late === null ? whole : `${whole}. ${late}`;
  return (
    <section aria-label={whole}>
      <a className={styles.entry} href={href} onClick={open} aria-label={things === null ? name : `${name}: ${things}`}>
        <OglIcon name="Send" />
        <span><b>{whole}</b>{late === null ? null : <>{" "}<small>{late}</small></>}</span>
        {/* The space keeps the visible text "Predaja rada 2" a part of the name read aloud (axe label-content-name-mismatch). */}
        {things === null ? null : <>{" "}<b className={styles.count} aria-hidden="true">{before}</b></>}
        <OglIcon name="ChevronRight" size={15} />
      </a>
      {things === null ? null : <small className={styles.note} aria-hidden="true">{things}</small>}
    </section>
  );
}
