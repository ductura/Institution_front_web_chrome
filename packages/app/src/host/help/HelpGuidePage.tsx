"use client";

import { appHref } from "../../../../../src/components/index.ts";
import { useHost } from "../context";
import { DocPage } from "../public/doc/DocPage";
import doc from "../public/doc/doc.module.css";
import type { Guide } from "./guide";

/**
 * UPUTE-NASTAVNIK-ADMIN: a role's guide, static text that reads nothing from the server. The groups
 * are the page's index.
 */
export default function HelpGuidePage({ guide, testId }: { guide: Guide; testId: string }) {
  const { base, role } = useHost();
  return (
    <section className="page" data-role={role ?? undefined} data-e2={testId}>
      <DocPage title={guide.title} sub={guide.lead} contents={guide.title} sections={guide.groups.map((group) => ({
        id: `${testId}-${group.id}`,
        title: group.title,
        content: group.sections.map((section) => (
          <div key={section.id}>
            <h3>{section.title}</h3>
            <p>{section.intro}</p>
            <ol className={doc.steps}>{section.steps.map((step) => <li key={step}>{step}</li>)}</ol>
            {section.links !== undefined && section.links.length > 0 ? (
              <ul className={doc.links}>
                {section.links.map((link) => (
                  <li key={link.href}><a href={appHref(base, link.href)}>{link.label}</a></li>
                ))}
              </ul>
            ) : null}
          </div>
        )),
      }))} />
    </section>
  );
}
