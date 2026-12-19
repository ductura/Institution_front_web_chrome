import type { ReactNode } from "react";

import { Download, SiteFooter } from "./Download";
import { Hero } from "./Hero";
import { How } from "./How";
import { Institutions } from "./Institutions";
import styles from "./Landing.module.css";
import { Privacy } from "./Privacy";
import { Questions } from "./Questions";
import { SiteHeader } from "./SiteHeader";
import { Teacher } from "./Teacher";

/**
 * The public home page after koncepti/naslovnica (DAN-1520), ported section
 * by section from the top. Text: `messagesHr.landing`.
 */
/** The links lead to the edge's absolute paths (./edge.ts), so the page takes no base; `base` stays for callers. */
export function Landing({ notice }: { base?: string; notice?: ReactNode }) {
  return (
    <div className={styles.landing}>
      <SiteHeader />
      <div className={styles.backdrop} aria-hidden="true" />
      <main id="sadrzaj" className={styles.main}>
        <div className={styles.notice}>{notice}</div>
        <div className={styles.opening}>
          <Hero />
        </div>
        <How />
        <Teacher />
        <Privacy />
        <Institutions />
        <Questions />
        <Download />
      </main>
      <SiteFooter />
    </div>
  );
}
