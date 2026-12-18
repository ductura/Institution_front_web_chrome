"use client";

// ED-RAD-POPIS: "Predaja rada" of the Rad tab as one row (it was a link block of the top bar's module). A plain click opens
// the editor's submission dialog when the page holds one, otherwise it goes to the submission steps; without a network the
// row is disabled and says why; nothing on a read only work. The count is the same one the Provjera tab shows.
import { useOnline } from "../../../../../../../src/client/online-status.ts";
import { requestSubmitDialog } from "../../../../../../../src/components/editor/commands/submit-dialog-event.ts";
import { beforeCountText } from "../../../../../../../src/components/editor/submission-rehearsal/declaration-gate.ts";
import { appHref } from "../../../../../../../src/components/shell/nav.ts";
import { messagesHr as t } from "../../../../../../../src/lib/i18n/messages.hr.ts";
import { WorkRow } from "./WorkRow";

export type SubmitRowProps = {
  assignmentId: string;
  base?: string;
  readOnly?: boolean;
  inert?: boolean;
  /** The number of things to look at before submitting (null while unknown). */
  useBeforeCount?: () => number | null;
  /** Called with the submission steps' address when the page holds no submission dialog. */
  onNavigate: (href: string) => void;
};

const noCount = (): number | null => null;

export function SubmitRow({ assignmentId, base = "", readOnly = false, inert = false, useBeforeCount = noCount, onNavigate }: SubmitRowProps) {
  const online = useOnline();
  const before = useBeforeCount();
  if (readOnly) return null;
  const things = before !== null && before > 0 ? beforeCountText(before) : null;
  const meta = online ? things : t.workspace.submitOffline;
  return (
    <div role="group" aria-label={t.workspace.submitWork}>
      <WorkRow icon="Send" title={t.workspace.submitWork} meta={meta} disabled={!online} aria-disabled={inert || !online ? true : undefined}
        onClick={() => {
          if (inert) return;
          if (!requestSubmitDialog()) onNavigate(appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`));
        }} />
    </div>
  );
}
