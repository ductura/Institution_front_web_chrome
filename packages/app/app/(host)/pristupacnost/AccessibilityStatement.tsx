"use client";

import { formatDate } from "@ductura/ui";

import { appHref } from "../../../../../src/components/shell/nav.ts";

import { useLocale } from "../../../src/i18n";
import { useHost } from "../../../src/host/context";
import { BareMain, DocPage } from "../../../src/host/public/doc/DocPage";
import doc from "../../../src/host/public/doc/doc.module.css";
import BarrierReport from "./BarrierReport";
import { COMPLIANCE, ENFORCEMENT_BODY, STATEMENT_PREPARED, statementEn, statementHr } from "./statement";

/**
 * "Izjava o pristupačnosti" (WEB-1805, M11.6, F-03): public, outside the
 * shell, in the interface language. Every heading is a real heading, so a
 * screen reader can move by sections; the contact of the enforcement body is
 * a description list.
 */
export default function AccessibilityStatement() {
  const { base } = useHost();
  const { locale } = useLocale();
  const t = locale === "en" ? statementEn : statementHr;
  const body = ENFORCEMENT_BODY;
  const [before = "", after = ""] = t.preparation.prepared.split("{date}");
  return (
    <BareMain>
      <DocPage title={t.title} sub={t.intro} back={{ href: appHref(base, "/"), label: t.home }} contents={t.title} sections={[
        { id: "status", title: t.status.heading, content: <><p>{t.scope}</p><p>{t.status[COMPLIANCE]}</p></> },
        { id: "provjereno", title: t.checked.heading, content: <ul className={doc.rows}>{t.checked.items.map((item) => <li key={item}>{item}</li>)}</ul> },
        { id: "nepristupacno", title: t.inaccessible.heading, content: (
          <>
            <p>{t.inaccessible.lead}</p>
            <h3>{t.inaccessible.nonCompliance.heading}</h3>
            <ul className={doc.rows}>{t.inaccessible.nonCompliance.items.map((item) => <li key={item}>{item}</li>)}</ul>
            <h3>{t.inaccessible.burden.heading}</h3>
            <p>{t.inaccessible.burden.text}</p>
            <h3>{t.inaccessible.outOfScope.heading}</h3>
            <p>{t.inaccessible.outOfScope.text}</p>
          </>
        ) },
        { id: "priprema", title: t.preparation.heading, content: (
          <>
            <p>
              {before}
              <time dateTime={STATEMENT_PREPARED.slice(0, 10)}>{formatDate(STATEMENT_PREPARED, locale)}</time>
              {after}
            </p>
            <p>{t.preparation.method}</p>
          </>
        ) },
        { id: "kontakt", title: t.feedback.heading, content: <p>{t.feedback.text}</p> },
        { id: "prepreka", title: t.barrier.heading, content: <BarrierReport text={t.barrier} /> },
        { id: "nadzor", title: t.enforcement.heading, content: (
          <>
            <p>{t.enforcement.text}</p>
            <h3>{body.name}</h3>
            <dl className={doc.terms}>
              <div><dt>{t.enforcement.address}</dt><dd>{body.address}</dd></div>
              <div><dt>{t.enforcement.phone}</dt><dd><a href={`tel:${body.phone.replace(/\s/g, "")}`}>{body.phone}</a></dd></div>
              <div><dt>{t.enforcement.email}</dt><dd><a href={`mailto:${body.email}`}>{body.email}</a></dd></div>
              <div><dt>{t.enforcement.web}</dt><dd><a href={body.web}>{body.web.replace(/^https:\/\//, "")}</a></dd></div>
            </dl>
          </>
        ) },
      ]} />
    </BareMain>
  );
}
