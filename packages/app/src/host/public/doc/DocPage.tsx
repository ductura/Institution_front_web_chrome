import type { ReactNode } from "react";

import { LookPage, type LookPageProps } from "../../student/look/Look";
import styles from "./doc.module.css";

export type DocSection = { readonly id: string; readonly title: string; readonly content: ReactNode };

export type DocPageProps = Pick<LookPageProps, "title" | "sub" | "back"> & {
  /** What the index is called for a screen reader. */
  readonly contents: string;
  /** The name of the page over its index, when the title itself does not say it. */
  readonly name?: string;
  readonly sections: readonly DocSection[];
  /** The quiet end of the page. */
  readonly end?: ReactNode;
};

/** A page that is read: the index on the left, the text in one calm column, a serif heading and a hairline per section. */
export function DocPage({ title, sub, back, contents, name, sections, end }: DocPageProps) {
  return (
    <LookPage title={title} sub={sub} back={back}>
      <div className={styles.doc}>
        <nav aria-label={contents}>
          {name === undefined ? null : <p>{name}</p>}
          <ul>{sections.map((section) => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ul>
        </nav>
        <div>
          {sections.map(({ id, title: heading, content }) => (
            <div key={id} id={id} className={styles.part}>
              <section aria-labelledby={`${id}-naslov`}>
                <h2 id={`${id}-naslov`}>{heading}</h2>
                {content}
              </section>
            </div>
          ))}
          {end === undefined ? null : <footer>{end}</footer>}
        </div>
      </div>
    </LookPage>
  );
}

/** The main of a page that stands alone, without the shell. */
export function BareMain({ children }: { children: ReactNode }) {
  return <main id="sadrzaj" tabIndex={-1} className={styles.bare} data-page="true">{children}</main>;
}
