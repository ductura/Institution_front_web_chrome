"use client";

// VIZ-UPIS-KODOM (Daniel 30. 11.): courses come from ISVU by themselves, so enrolling by code is only a fallback
// (a transfer, something ISVU did not recognise). It is no longer a gold button in the page's head; it lives in
// quiet places, and every one of them opens the one existing flow, the page /upis (EnrolForm). Prototype:
// pregled/koncepti/staklo-2/stol-upis-kodom.html, places 2, 4, 5 and 8 (3 waits for the shared search).
import { Button, ContextMenu, type MenuEntry, type MenuPoint } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { nextPath, type Base } from "../../../bases";
import { coursesText as t } from "./messages.hr";
import own from "./courses.module.css";

/** The one way into the enrol flow, the same from every place. */
export function useEnrolRoute(base: Base): () => void {
  const router = useRouter();
  return () => router.push(nextPath(base, "/student/upis-u-kolegij"));
}

const ENTRIES: readonly MenuEntry[] = [{ kind: "item", id: "enroll", label: t.enroll }];

/**
 * Place 2: the "Više" menu (three dots) next to the page title. Over the shared ContextMenu: arrows, Home and End move,
 * Escape and Tab close it and the focus goes back to this button, a press outside closes it. Items that do not exist
 * in the app ("Osvježi iz ISVU-a", "Izvezi popis") are not drawn; add them to ENTRIES when the app has them.
 */
export function MoreMenu({ base }: { base: Base }) {
  const enrol = useEnrolRoute(base);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const [anchor, setAnchor] = useState<MenuPoint | null>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={own.more}
        aria-label={t.more}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        // The menu closes itself on a press outside, and a press on this button is outside: remember it was open.
        onPointerDown={() => { wasOpen.current = anchor !== null; }}
        onClick={() => {
          const closing = wasOpen.current || anchor !== null;
          wasOpen.current = false;
          if (closing) return setAnchor(null);
          const box = button.current?.getBoundingClientRect();
          // The focus goes to the button first (Safari does not focus on click), so the menu hands it back here.
          button.current?.focus();
          setAnchor(box ? { x: box.left, y: box.bottom + 6 } : { x: 0, y: 0 });
        }}
      >
        <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" focusable="false" fill="currentColor">
          <circle cx="3" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="13" cy="8" r="1.25" />
        </svg>
      </button>
      <ContextMenu
        anchor={anchor}
        entries={ENTRIES}
        label={t.moreMenu}
        onSelect={(id) => { if (id === "enroll") enrol(); }}
        onClose={() => setAnchor(null)}
      />
    </>
  );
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
