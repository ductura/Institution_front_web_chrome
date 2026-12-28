"use client";

import { LinkArrow } from "@ductura/ui";
import type { ReactNode } from "react";

import look from "../../student/look/look.module.css";
import { BareMain, DocPage } from "../doc/DocPage";
import styles from "../doc/doc.module.css";
import { EDGE_LINK } from "../landing/edge";
import {
  DOWNLOADS_PATH,
  FOOTER_LINKS,
  infoText,
  type Block,
  type InfoPageContent,
  type Rich,
} from "./content.hr";

const isExternal = (href: string) => /^https?:\/\//.test(href);

/** Inline content: an address of this site is a plain link the host opens through its router; any other opens its own tab. */
export function RichText({ text }: { text: Rich }): ReactNode {
  if (typeof text === "string") return text;
  return text.map((part, index) => {
    if (typeof part === "string") return part;
    if ("b" in part) return <b key={index}>{part.b}</b>;
    return isExternal(part.href) ? (
      <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.label}<LinkArrow external /></a>
    ) : (
      <a key={index} href={part.href}>{part.label}<LinkArrow /></a>
    );
  });
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "p":
      return <p><RichText text={block.text} /></p>;
    case "list":
      return <ul className={styles.rows}>{block.items.map((item, i) => <li key={i}><RichText text={item} /></li>)}</ul>;
    case "terms":
      return (
        <dl className={styles.terms}>
          {block.rows.map((row) => (
            <div key={row.term}><dt>{row.term}</dt><dd><RichText text={row.text} /></dd></div>
          ))}
        </dl>
      );
    case "faq":
      return (
        <div className={styles.faq}>
          {block.items.map((item) => (
            <details key={item.question}>
              <summary>{item.question}</summary>
              <p><RichText text={item.answer} /></p>
            </details>
          ))}
        </div>
      );
  }
}

/**
 * One of the public information pages (D-318): no session is read, no sign-in is asked. Each section sits in an
 * anchor of its own (the home page's Windows and macOS buttons lead to those of /preuzimanja).
 */
export function InfoPage({ page }: { page: InfoPageContent }) {
  return (
    <BareMain>
      <DocPage title={`${page.heading[0]} ${page.heading[1]}`} sub={page.lead} contents={infoText.contents} name={page.eyebrow}
        sections={page.sections.map((section) => ({
          id: section.id, title: section.title, content: section.blocks.map((block, index) => <BlockView key={index} block={block} />),
        }))}
        end={
          <>
            {page.path === DOWNLOADS_PATH ? <p><a className={look.btn} {...EDGE_LINK}>{infoText.continueInBrowser}</a></p> : null}
            <nav aria-label={infoText.footer}>
              <p>{infoText.otherPages}</p>
              <ul>
                {FOOTER_LINKS.map((link) => (
                  <li key={link.href}><a href={link.href} aria-current={page.path === link.href ? "page" : undefined}>{link.label}</a></li>
                ))}
              </ul>
            </nav>
          </>
        } />
    </BareMain>
  );
}
