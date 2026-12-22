"use client";

// VIZ-UPIS-KODOM (Daniel 30. 11.): courses come from ISVU by themselves, so enrolling by code is only a fallback
// (a transfer, something ISVU did not recognise). It is no longer a gold button in the page's head; it lives in
// quiet places, and every one of them opens the one existing flow, the page /upis (EnrolForm). Prototype:
// pregled/koncepti/staklo-2/stol-upis-kodom.html, places 4, 5 and 8 (3 waits for the shared search; the
// "Više" menu of place 2 held one item, the same as the button beside it, so it is gone).
import { Button } from "@ductura/ui";
import { useRouter } from "next/navigation";

import { nextPath, type Base } from "../../../bases";
import { coursesText as t } from "./messages.hr";
import own from "./courses.module.css";

/** The one way into the enrol flow, the same from every place. */
export function useEnrolRoute(base: Base): () => void {
  const router = useRouter();
  return () => router.push(nextPath(base, "/student/upis-u-kolegij"));
}

/**
 * Place 4: under the title, where the courses came from, and a quiet link for when something is missing.
 * The student's read carries no time of the last sync, so `syncedAt` stays unset and the line says only where the
 * courses come from; with a time (already formatted by the caller) it says when too.
 */
export function SyncLine({ base, syncedAt }: { base: Base; syncedAt?: string | null }) {
  const enrol = useEnrolRoute(base);
  return (
    <p className={own.sync}>
      <span>{syncedAt ? t.syncedAt.replace("{when}", syncedAt) : t.fromIsvu}</span>
      <Button tone="ghost" size="small" onClick={enrol}>{t.missing}</Button>
    </p>
  );
}

/** Daniel 6. 12.: at the foot of Moji kolegiji, the quiet link for when something is missing, without the sync line. */
export function MissingButton({ base }: { base: Base }) {
  const enrol = useEnrolRoute(base);
  return <Button tone="ghost" size="small" onClick={enrol}>{t.missing}</Button>;
}

/** Place 5: the dashed empty spot at the end of the list of courses, where a course would have appeared. */
export function AddCourseSlot({ base }: { base: Base }) {
  const enrol = useEnrolRoute(base);
  return (
    <button type="button" className={own.slot} onClick={enrol}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M8 3v10M3 8h10" />
      </svg>
      {t.addSlot}
    </button>
  );
}

/**
 * Place 8: shown only when ISVU did not recognise something. The app has no such signal yet (the courses read
 * carries none), so the page passes nothing and this draws nothing; nothing is guessed. `count` is how many.
 */
export function UnrecognisedNotice({ base, count }: { base: Base; count?: number | null }) {
  const enrol = useEnrolRoute(base);
  if (typeof count !== "number" || !Number.isFinite(count) || count < 1) return null;
  return (
    <section className={own.notice} aria-labelledby="neprepoznato-n">
      <div>
        <b id="neprepoznato-n">{count === 1 ? t.unrecognisedOne : t.unrecognisedMany.replace("{n}", String(count))}</b>
        <span>{t.unrecognisedBody}</span>
      </div>
      <Button tone="secondary" size="small" onClick={enrol}>{t.unrecognisedAction}</Button>
    </section>
  );
}
