"use client";

import { Notice } from "@ductura/ui";
import type { ReactNode } from "react";

import { EDGE_LINK } from "../landing/edge";
import {
  DOWNLOADS_PATH,
  FOOTER_LINKS,
  infoText,
  type Block,
  type InfoPageContent,
  type Rich,
} from "./content.hr";
import styles from "./InfoPage.module.css";

const isExternal = (href: string) => /^https?:\/\//.test(href);

/** Inline content: an address of this site is a plain link the host opens through its router; any other opens its own tab. */
export function RichText({ text }: { text: Rich }): ReactNode {
  if (typeof text === "string") return text;
  return text.map((part, index) => {
    if (typeof part === "string") return part;
    if ("b" in part) return <b key={index}>{part.b}</b>;
    return isExternal(part.href) ? (
      <a key={index} href={part.href} target="_blank" rel="noopener noreferrer">{part.label}</a>
    ) : (
      <a key={index} href={part.href}>{part.label}</a>
    );
  });
}

function BlockView({ block }: { block: Block }) {
  switch (block.kind) {
    case "p":
      return <p><RichText text={block.text} /></p>;
    case "list":
      return <ul>{block.items.map((item, i) => <li key={i}><RichText text={item} /></li>)}</ul>;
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
    case "waiting":
      return <Notice tone="info"><b>{block.label}:</b> {block.text}</Notice>;
  }
}

/**
 * One of the public information pages (D-318): no session is read, no sign-in is asked. The page is a list of
 * sections, each with an anchor of its own (the home page's Windows and macOS buttons lead to those of /preuzimanja).
 */
export function InfoPage({ page }: { page: InfoPageContent }) {
  const downloads = page.path === DOWNLOADS_PATH;
  return (
    <main id="sadrzaj" tabIndex={-1} className={`page ${styles.page}`}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>{page.eyebrow}</p>
        <h1>
          <span className={styles.line}>{page.heading[0]}</span>
          <span className={styles.line}>{page.heading[1]}</span>
        </h1>
        <p>{page.lead}</p>
        {page.draft !== undefined && <Notice tone="info"><b>{infoText.draft}</b> {page.draft}</Notice>}
      </header>

      {page.sections.length > 3 && (
        <nav aria-label={infoText.contents}>
          <ul className={styles.contents}>
            {page.sections.map((section) => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}
          </ul>
        </nav>
      )}

      {page.sections.map((section) => (
        <section key={section.id} id={section.id} aria-labelledby={`h-${section.id}`}>
          <h2 id={`h-${section.id}`}>{section.title}</h2>
          {section.blocks.map((block, index) => <BlockView key={index} block={block} />)}
        </section>
      ))}

      {downloads && (
        <p><a {...EDGE_LINK}>{infoText.continueInBrowser}</a></p>
      )}

      <nav className={styles.footer} aria-label={infoText.footer}>
        <ul>
          {FOOTER_LINKS.map((link) => (
            <li key={link.href}><a href={link.href} aria-current={page.path === link.href ? "page" : undefined}>{link.label}</a></li>
          ))}
        </ul>
      </nav>
    </main>
  );
}
