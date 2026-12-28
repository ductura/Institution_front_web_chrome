"use client";

// VIZ-UPIS-KODOM: courses come from ISVU by themselves; enrolling by code is a quiet fallback with one flow behind it.
import { useRouter } from "next/navigation";

import { nextPath, type Base } from "../../../bases";
import { coursesText as t } from "./messages.hr";
import look from "../look/look.module.css";

/** The one way into the enrol flow, the same from every place. */
export function useEnrolRoute(base: Base): () => void {
  const router = useRouter();
  return () => router.push(nextPath(base, "/student/upis-u-kolegij"));
}

/**
 * Shown only when ISVU did not recognise something. The app has no such signal yet (the courses read
 * carries none), so the page passes nothing and this draws nothing; nothing is guessed. `count` is how many.
 */
export function UnrecognisedNotice({ base, count }: { base: Base; count?: number | null }) {
  const enrol = useEnrolRoute(base);
  if (typeof count !== "number" || !Number.isFinite(count) || count < 1) return null;
  return (
    <section className={look.notice} aria-labelledby="neprepoznato-n">
      <p><b id="neprepoznato-n">{count === 1 ? t.unrecognisedOne : t.unrecognisedMany.replace("{n}", String(count))}</b> {t.unrecognisedBody}</p>
      <button type="button" className={look.link} onClick={enrol}>{t.unrecognisedAction}</button>
    </section>
  );
}
