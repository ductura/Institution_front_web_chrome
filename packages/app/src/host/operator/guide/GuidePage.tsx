"use client";

import { Card, PageFrame } from "@ductura/ui";

import pageStyles from "../operator-page.module.css";
import { useHost } from "../../context";
import { guideMessages as t } from "./messages.hr";
import { guideGroups } from "./view";

/** MI-UPUTE: the network engineer's handbook, static text; it reads nothing from the server. */
export default function GuidePage() {
  const { role } = useHost();
  return (
    <section className={`page ${pageStyles.frame}`} data-role={role ?? undefined} data-e2="operator-guide">
      <PageFrame title={t.title} lede={t.lead}>
        <Card title={t.privacyTitle} level={2}><p>{t.privacy}</p></Card>
        {guideGroups().map((group) => (
          <section key={group.id} aria-labelledby={`guide-${group.id}`}>
            <h2 id={`guide-${group.id}`}>{group.title}</h2>
            {group.sections.map((section) => (
              <Card key={section.id} title={section.title} level={3}>
                <p>{section.intro}</p>
                <ul>{section.steps.map((step) => <li key={step}>{step}</li>)}</ul>
              </Card>
            ))}
          </section>
        ))}
      </PageFrame>
    </section>
  );
}
