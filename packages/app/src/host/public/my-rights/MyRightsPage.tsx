"use client";

import { Notice } from "@ductura/ui";

import { LookPage } from "../../student/look/Look";
import { myRightsMessages as t } from "./messages.hr";
import styles from "./rights.module.css";

/** NF-7 OA-5: "Moja prava", static help for any signed-in account; no read, no write. Each right beside what to do for it. */
export default function MyRightsPage() {
  return (
    <LookPage title={t.title} sub={t.lead}>
      <div className={styles.rights}>
        {t.sections.map((section) => (
          <section key={section.id} aria-labelledby={`prava-${section.id}`}>
            <h2 id={`prava-${section.id}`}>{section.heading}</h2>
            <div>
              <p>{section.text}</p>
              {"details" in section && section.details.map(detail => (
                <div key={detail.heading} style={{ marginBlockStart: "1em" }}>
                  <h3>{detail.heading}</h3>
                  <p>{detail.text}</p>
                </div>
              ))}
            </div>
          </section>
        ))}
        <footer><p>{t.contact}</p><Notice tone="info">{t.pendingReview}</Notice></footer>
      </div>
    </LookPage>
  );
}
