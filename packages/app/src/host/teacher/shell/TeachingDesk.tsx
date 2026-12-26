"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { BASE, routerPath } from "../../../bases";
import { pathMatches } from "../../../routes";
import { todayLine } from "../../student/home/format";
import styles from "./TeachingDesk.module.css";

// Match route templates, so nested task editors and submission flows keep their own layout.
const home = "/nastavnik/moji-kolegiji";
const course = home + "/[courseId]";
const coursePages = new Set([course, course + "/popis-studenata", course + "/grupe/[grupa]"]);
const task = "/nastavnik/zadatak/[assignmentId]";
const taskPages = new Set([
  "/nastavnik/zadatak/novi", task + "/uredi", task + "/produljenje", course + "/prijenos-zadataka",
]);
const paths = new Set([
  ...taskPages,
  home, ...coursePages, "/nastavnik/kolegiji-i-kodovi",
  home + "/[courseId]/zbirni-pregled", "/nastavnik/kalendar", "/nastavnik/brz-put",
  "/nastavnik/zbirni-pregled", "/nastavnik/radovi-uz-mentora", "/nastavnik/radovi-uz-mentora/dnevnik-prakse",
]);

// The rail links to the institution's home, while the page itself uses the generic route.
function destination(anchor: Element): string | null {
  const href = anchor.getAttribute("href");
  if (!href?.startsWith(BASE + "/") || anchor.matches("[download],[data-edge]") ||
    (anchor.getAttribute("target") ?? "_self") !== "_self") return null;
  const target = routerPath(href.split("#")[0]!);
  const route = target.split("?")[0]!;
  if (/^\/fakultet\/[a-z0-9-]{2,32}\/nastavnik\/moji-kolegiji$/.test(route)) return target;
  if (!route.startsWith("/nastavnik/")) return null;
  for (const template of paths) if (pathMatches(template, route)) return target;
  return null;
}

function TeachingHeader({ label }: { label?: string | undefined }) {
  const router = useRouter();
  useEffect(() => {
    let timer: number | undefined;
    let pending: Element | null = null;
    let last: { target: string; at: number } | undefined;
    const cancel = () => {
      window.clearTimeout(timer);
      pending = null;
    };
    const prepare = (anchor: Element) => {
      cancel();
      const target = destination(anchor);
      if (!target || !anchor.isConnected || document.hidden || !navigator.onLine) return;
      const at = Date.now();
      if (last?.target === target && at - last.at < 1000) return;
      // 'auto' only prepares the shell. These dynamic pages read permissions and
      // private data in the mounted client, so the route can be prepared separately.
      router.prefetch(target, { kind: "full" });
      last = { target, at };
    };
    const warm = (event: Event) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!anchor) return;
      if (event.type !== "pointerover") {
        prepare(anchor);
        return;
      }
      // Crossing the icon, count or title within a row must not restart the delay.
      if (anchor === pending) return;
      cancel();
      pending = anchor;
      timer = window.setTimeout(() => prepare(anchor), 55);
    };
    const leave = (event: PointerEvent) => {
      if (pending && !(event.relatedTarget instanceof Node && pending.contains(event.relatedTarget))) cancel();
    };
    document.addEventListener("pointerover", warm);
    document.addEventListener("pointerout", leave);
    document.addEventListener("focusin", warm);
    document.addEventListener("touchstart", warm, { passive: true });
    return () => {
      cancel();
      document.removeEventListener("pointerover", warm);
      document.removeEventListener("pointerout", leave);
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

// The course list screens keep the smaller title of the other list pages.
const listPages = new Set([home, course + "/popis-studenata", "/nastavnik/kolegiji-i-kodovi", home + "/[courseId]/zbirni-pregled"]);

export function TeachingDesk({ path, label, children }: { path: string; label: string; children: ReactNode }) {
  if (!paths.has(path)) return <>{children}</>;
  return <div className={styles.desk} data-teaching={path === home ? "courses" : coursePages.has(path) ? "course" : taskPages.has(path) ? "assignment" : "page"} data-list={listPages.has(path) ? "" : undefined}>
    <TeachingHeader label={path === home ? undefined : label} />
    {children}
  </div>;
}
