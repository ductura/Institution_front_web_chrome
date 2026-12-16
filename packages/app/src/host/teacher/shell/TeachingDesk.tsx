"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BASE, routerPath } from "../../../bases";
import { pathMatches } from "../../../routes";
import { todayLine } from "../../student/home/format";
import styles from "./TeachingDesk.module.css";

// Match route templates, so nested task editors and submission flows keep their own layout.
const home = "/nastavnik/moji-kolegiji";
const paths = new Set([
  home, home + "/[courseId]", "/nastavnik/kolegiji-i-kodovi", home + "/[courseId]/popis-studenata",
  home + "/[courseId]/zbirni-pregled", "/nastavnik/kalendar", "/nastavnik/brz-put",
  "/nastavnik/zbirni-pregled", "/nastavnik/radovi-uz-mentora", "/nastavnik/radovi-uz-mentora/dnevnik-prakse",
]);

// Warm only the intended destination. The router still owns the navigation
// and each screen reads its own current data and permissions.
function TeachingHeader({ label }: { label?: string | undefined }) {
  const router = useRouter();
  useEffect(() => {
    let timer: number | undefined;
    const warm = (event: Event) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      const href = anchor?.getAttribute("href");
      if (!href?.startsWith(BASE + "/nastavnik/") || anchor?.hasAttribute("data-edge")) return;
      const target = routerPath(href.split("#")[0]!);
      const route = target.split("?")[0]!;
      if (![...paths].some(template => pathMatches(template, route))) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (anchor?.matches(":hover,:focus") || event.type === "touchstart") router.prefetch(target);
      }, event.type === "pointerover" ? 90 : 0);
    };
    document.addEventListener("pointerover", warm);
    document.addEventListener("focusin", warm);
    document.addEventListener("touchstart", warm, { passive: true });
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("pointerover", warm);
      document.removeEventListener("focusin", warm);
      document.removeEventListener("touchstart", warm);
    };
  }, [router]);
  const [day, setDay] = useState("");
  useEffect(() => {
    const update = () => setDay(todayLine(Date.now()));
    update();
    const timer = window.setInterval(update, 60000);
    return () => window.clearInterval(timer);
  }, []);
  return <div className={styles.date}>
    <span>Nastava{label && <><span aria-hidden="true">/</span> <strong>{label}</strong></>}</span>
    <span>{day.replace(/\s+\d{4}\.$/, "")}
      <button type="button" aria-label="Pretraži" onClick={() =>
        document.querySelector<HTMLButtonElement>('aside button[data-rail-art="search"]')?.click()}>
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round">
          <circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>
        </svg>
      </button>
    </span>
  </div>;
}

export function TeachingDesk({ path, label, children }: { path: string; label: string; children: ReactNode }) {
  if (!paths.has(path)) return <>{children}</>;
  return <div className={styles.desk} data-teaching={path === home ? "courses" : "page"}>
    <TeachingHeader label={path === home ? undefined : label} />
    {children}
  </div>;
}
