"use client";

import { Card, PageFrame } from "@ductura/ui";

import { appHref } from "../../../../../src/components/index.ts";
import { useHost } from "../context";
import type { Guide } from "./guide";

/**
 * UPUTE-NASTAVNIK-ADMIN: a role's guide, static text that reads nothing from the server. The frame and cards are
 * those of the operator's guide (MI-UPUTE); the look is the Design Studio's, nothing visual is new here.
 */
export default function HelpGuidePage({ guide, testId }: { guide: Guide; testId: string }) {
  const { base, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined} data-e2={testId}>
      <PageFrame title={guide.title} lede={guide.lead}>
        {guide.groups.map((group) => (
          <section key={group.id} aria-labelledby={`${testId}-${group.id}`}>
            <h2 id={`${testId}-${group.id}`}>{group.title}</h2>
            {group.sections.map((section) => (
              <Card key={section.id} title={section.title} level={3}>
                <p>{section.intro}</p>
                <ul>{section.steps.map((step) => <li key={step}>{step}</li>)}</ul>
                {section.links !== undefined && section.links.length > 0 ? (
                  <ul>
                    {section.links.map((link) => (
                      <li key={link.href}><a href={appHref(base, link.href)}>{link.label}</a></li>
                    ))}
                  </ul>
                ) : null}
              </Card>
            ))}
          </section>
        ))}
      </PageFrame>
    </section>
  );
}
