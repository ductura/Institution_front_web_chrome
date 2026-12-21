// IDE-F3-WEB-PREDAJA-BLOK: too few or too many words, said clearly before and at the submission, with the way back
// to the text. Advice only: no caller closes a button for it.
import { Notice } from "@ductura/ui";

import { rehearsalMessagesHr as t } from "../../../../../../../src/components/editor/submission-rehearsal/messages.hr";
import type { Requirements } from "../../../../../../../src/components/editor/submission-rehearsal/rehearsal-model";
import { lengthNotice, type LengthNotice } from "../../../../../../../src/components/editor/submission-rehearsal/word-range";

/** The notice for the words the server holds; null while either is unknown, inside the range or without one. */
export function noticeFor(words: number | null, requirements: Requirements): LengthNotice | null {
  return words === null || requirements?.kind !== "ready" ? null : lengthNotice(words, requirements.wordRange);
}

export function LengthNote({ notice, workHref }: { readonly notice: LengthNotice; readonly workHref?: string }) {
  return (
    <Notice tone="warn">
      <p data-word-range={notice.kind}>
        <b>{notice.title}.</b> {notice.text}
        {workHref !== undefined && <>{" "}<a href={workHref}>{notice.kind === "low" ? t.lengthOpen : t.lengthOpenHigh}</a></>}
      </p>
    </Notice>
  );
}

/** Steps 3 and 4: the notice, or that the range could not be read. Nothing inside the range, without one or while reading. */
export function LengthLine({ words, requirements, workHref }: { readonly words: number | null; readonly requirements: Requirements; readonly workHref: string }) {
  if (requirements !== null && requirements.kind !== "ready") return <p className="meta">{t.rangeUnavailable}</p>;
  const notice = noticeFor(words, requirements);
  return notice === null ? null : <LengthNote notice={notice} workHref={workHref} />;
}
