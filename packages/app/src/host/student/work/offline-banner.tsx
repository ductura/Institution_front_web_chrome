// E-7 `bez-mreze` and STU-BEZ-MREZE: the polite note of the work frame, kept apart from frame.tsx so the
// shell can show it on every student page without loading the editor's modules.
import type { ReactNode } from "react";

import { useOnline } from "../../../../../../src/client/online-status.ts";
import { workText } from "./messages.hr";
import styles from "./frame.module.css";

export function Banner({ lead, children }: { lead?: string; children: ReactNode }) {
  return (
    <div className={styles.banner} role="status">
      <p>{lead ? <b>{lead} </b> : null}{children}</p>
    </div>
  );
}

/** Shown only while the browser reports no network; the editor's sentence unless a page gives its own. */
export function OfflineBanner({ body = workText.offlineBody }: { body?: string } = {}) {
  const online = useOnline();
  return online ? null : <Banner lead={workText.offlineLead}>{body}</Banner>;
}

/**
 * STU-BEZ-MREZE: of the student's pages that draw their own frame, the submission's steps carry the shell's
 * offline note; the workspace (/student/radni-prostor/<id> and its teacher's view) already shows the editor's own.
 */
export function offlineOwnFrame(route: string): boolean {
  return /^\/student\/radni-prostor\/[^/]+\/predaja(\/|$)/.test(route);
}

/** STU-BEZ-MREZE: the note on the student's pages outside the editor (the shell and the submission's steps). */
export function StudentOfflineBanner() {
  return <OfflineBanner body={workText.offlinePageBody} />;
}
