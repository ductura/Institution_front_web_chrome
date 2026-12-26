"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { ICONS } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import styles from "./settings.module.css";

export type SettingsSection = {
  /** Its address on the page: `/profil#<id>`. */
  readonly id: string;
  readonly label: string;
  readonly content: ReactNode;
  /** In the page (it reads its own state), but with nothing to show this person, so not in the index either. */
  readonly empty?: boolean;
};

/** The address of the index itself, the way back to it on a phone. */
const INDEX = "#sve-postavke";

/** The section that holds the address, also when the address is of something inside a section. */
function sectionAt(hash: string, desk: HTMLElement | null): string | null {
  const target = hash.length > 1 ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  const section = target?.closest<HTMLElement>("[data-settings-section]") ?? null;
  return section !== null && desk?.contains(section) === true ? section.id : null;
}

/**
 * The settings as an index and one open section. The address keeps the open section, so a link from a notification
 * or another page opens its own and the browser's Back works. Every section stays in the page: a choice that is not
 * saved yet is still there after a look at another section. On a phone the index is a page of its own.
 */
export function SettingsDesk({ label, all, sections }: { label: string; all: string; sections: readonly SettingsSection[] }) {
  const desk = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);

  useEffect(() => {
    setChosen(sectionAt(window.location.hash, desk.current));
    let frame: number | null = null;
    const cancelFocus = () => {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    };
    const follow = () => {
      cancelFocus();
      const hash = window.location.hash;
      const id = sectionAt(hash, desk.current);
      // An address outside the settings, such as "Preskoči na sadržaj", is not theirs: it changes nothing here.
      if (id === null && hash !== INDEX && hash !== "") return;
      setChosen(id);
      // The opened section takes the focus once it is shown, as an ordinary link to a part of the page would give it.
      frame = requestAnimationFrame(() => {
        frame = null;
        // A skip link may already have moved focus before its hashchange event arrives.
        if (window.location.hash !== hash) return;
        const target = id === null ? desk.current?.querySelector<HTMLElement>("nav a") : document.getElementById(id);
        target?.focus({ preventScroll: true });
        if (window.matchMedia?.("(max-width: 899.98px)").matches) desk.current?.scrollIntoView();
      });
    };
    window.addEventListener("hashchange", follow);
    return () => {
      cancelFocus();
      window.removeEventListener("hashchange", follow);
    };
  }, []);

  const offered = sections.filter((section) => section.empty !== true);
  const open = offered.find((section) => section.id === chosen) ?? offered[0];

  return (
    <div className={styles.desk} ref={desk} data-open={chosen === null ? undefined : ""}>
      <nav aria-label={label}>
        {offered.map(({ id, label: name }) => (
          <a key={id} href={`#${id}`} aria-current={id === open?.id ? "true" : undefined}>{name}{ICONS.arrow}</a>
        ))}
      </nav>
      <div>
        <a className={`${look.back} ${styles.all}`} href={INDEX}>{ICONS.back}{all}</a>
        {sections.map(({ id, content }) => (
          <div key={id} id={id} data-settings-section="" tabIndex={-1} hidden={id !== open?.id}>{content}</div>
        ))}
      </div>
    </div>
  );
}
