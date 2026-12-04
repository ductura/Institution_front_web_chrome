"use client";

import { Card, Notice, PageFrame } from "@ductura/ui";

import { myRightsMessages as t } from "./messages.hr";

/** NF-7 OA-5: "Moja prava", static help for any signed-in account; no read, no write. Wave 4: the shared page frame. */
export default function MyRightsPage() {
  return (
    <section className="page">
      <PageFrame title={t.title} lede={t.lead}>
        <Notice tone="info">{t.pendingReview}</Notice>
        {t.sections.map((section) => (
          <Card key={section.id} level={2} title={section.heading}>
            <p>{section.text}</p>
          </Card>
        ))}
        <p>{t.contact}</p>
      </PageFrame>
    </section>
  );
}
