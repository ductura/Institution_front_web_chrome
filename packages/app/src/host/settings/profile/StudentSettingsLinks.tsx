import type { ReactNode } from "react";
import { useLocale } from "../../../i18n";
import styles from "./StudentSettingsLinks.module.css";

export function StudentSettingsLinks() {
  const { app: { profile: p }, locale } = useLocale();
  const links = [
    ["regija", p.region.heading], ["prikazi", p.views.heading],
    ["kalendar", locale === "en" ? "Calendar link" : "Veza za kalendar"],
    ["precaci", p.shortcuts.heading], ["izgled", p.display.heading],
    ["ime", p.name.heading], ["profil", locale === "en" ? "Status and photo" : "Stanje i slika"],
    ["potvrda", locale === "en" ? "Two-factor authentication" : "Dvostruka potvrda"],
    ["obavijesti", p.notifications.heading],
  ] as const;
  return (
    <nav className={styles.links} aria-label={p.title}>
      {links.map(([id, label]) => <a key={id} href={`#postavke-${id}`}>{label}</a>)}
    </nav>
  );
}

export function StudentSettingsSection({ id, children }: { id: string; children: ReactNode }) {
  return <div id={id} tabIndex={-1} className={styles.section}>{children}</div>;
}
