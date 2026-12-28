"use client";

// A submitted slides work, read-only: the list of slides, the chosen slide and its speaker notes. The same words and
// order as the teacher's reading (shared/slides), without revisions, comparison and export. No editor is mounted here.
import { useState } from "react";
import { Button } from "@ductura/ui";

import { LAYOUT_SLOTS, type Slide, type SlideBlock, type SlidesDocument } from "../../../../../editor-core/src/slides/index.ts";
import { fill, layoutNames, slidesReadingText as t, slotNames } from "../../shared/slides/messages.hr.ts";
import { slideTitle } from "../../shared/slides/document.ts";
import styles from "./SubmittedSlides.module.css";

function Block({ block }: { block: SlideBlock }) {
  if (block.type === "image") return <p className={styles.text}>{fill(t.imageBlock, { alt: block.alt })}</p>;
  if (block.type === "list") return <ul className={styles.items}>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>;
  return block.type === "heading" ? <h3 className={styles.heading}>{block.text}</h3> : <p className={styles.text}>{block.text}</p>;
}

/** The slide's place is the heading; layout, slots and notes are labels, so its own heading is the only one inside. */
function SlideView({ slide, index, total }: { slide: Slide; index: number; total: number }) {
  const name = fill(t.slideOf, { n: index + 1, total });
  return (
    <section aria-label={name} data-submitted-text="">
      <h2 className={styles.name}>{name}</h2>
      <dl className={styles.parts}>
        <div><dt className={styles.label}>{t.layout}</dt><dd className={styles.value}>{layoutNames[slide.layout]}</dd></div>
        {LAYOUT_SLOTS[slide.layout].map((slot) => {
          const blocks = slide.blocks.filter((block) => block.slot === slot);
          return blocks.length === 0 ? null : <div key={slot}><dt className={styles.label}>{slotNames[slot]}</dt><dd className={styles.value}>{blocks.map((block) => <Block key={block.id} block={block} />)}</dd></div>;
        })}
        <div><dt className={styles.label}>{t.notesTitle}</dt><dd className={styles.value}><p className={styles.text}>{slide.notes ?? t.noNotes}</p></dd></div>
      </dl>
      {slide.blocks.length === 0 && <p className={styles.empty}>{t.emptySlide}</p>}
    </section>
  );
}

export function SubmittedSlides({ document }: { document: SlidesDocument }) {
  const [chosen, setChosen] = useState(0);
  const { slides } = document;
  const shown = Math.min(chosen, slides.length - 1);
  const slide = slides[shown];
  if (slide === undefined) return <p role="status">{t.noSlides}</p>;
  return (
    <div className={styles.slides} data-submitted-slides="">
      <nav aria-label={t.slideListLabel}>
        <ol role="list" className={styles.list}>
          {slides.map((item, index) => (
            <li key={item.id}>
              <Button tone="secondary" onClick={() => setChosen(index)} aria-current={index === shown ? "true" : undefined}>
                <span className={styles.choice}>{fill(t.selectSlide, { n: index + 1, title: slideTitle(item) ?? t.untitled })}</span>
                {index === shown && <span className={styles.chosen} aria-hidden="true" />}
              </Button>
            </li>
          ))}
        </ol>
      </nav>
      <SlideView slide={slide} index={shown} total={slides.length} />
    </div>
  );
}
