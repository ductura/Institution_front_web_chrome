"use client";

// A submitted slides work, read-only: the list of slides, the chosen slide and its speaker notes. The same words and
// order as the teacher's reading (shared/slides), without revisions, comparison and export. No editor is mounted here.
import { useState } from "react";
import { Button } from "@ductura/ui";

import { LAYOUT_SLOTS, type Slide, type SlideBlock, type SlidesDocument } from "../../../../../editor-core/src/slides/index.ts";
import { fill, layoutNames, slidesReadingText as t, slotNames } from "../../shared/slides/messages.hr.ts";
import { slideTitle } from "../../shared/slides/document.ts";

function Block({ block }: { block: SlideBlock }) {
  if (block.type === "image") return <p>{fill(t.imageBlock, { alt: block.alt })}</p>;
  if (block.type === "list") return <ul>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>;
  return block.type === "heading" ? <h3>{block.text}</h3> : <p style={{ whiteSpace: "pre-wrap" }}>{block.text}</p>;
}

function SlideView({ slide, index, total }: { slide: Slide; index: number; total: number }) {
  const name = fill(t.slideOf, { n: index + 1, total });
  return (
    <section aria-label={name}>
      <h2>{name}</h2>
      <p>{t.layout}: {layoutNames[slide.layout]}</p>
      {slide.blocks.length === 0 ? <p>{t.emptySlide}</p> : LAYOUT_SLOTS[slide.layout].map((slot) => {
        const blocks = slide.blocks.filter((block) => block.slot === slot);
        return blocks.length === 0 ? null : <div key={slot}><h3>{slotNames[slot]}</h3>{blocks.map((block) => <Block key={block.id} block={block} />)}</div>;
      })}
      <h3>{t.notesTitle}</h3>
      <p style={{ whiteSpace: "pre-wrap" }}>{slide.notes ?? t.noNotes}</p>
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
    <div data-submitted-slides="">
      <nav aria-label={t.slideListLabel}>
        <ol>
          {slides.map((item, index) => (
            <li key={item.id}>
              <Button onClick={() => setChosen(index)} aria-current={index === shown ? "true" : undefined}>
                {fill(t.selectSlide, { n: index + 1, title: slideTitle(item) ?? t.untitled })}
              </Button>
            </li>
          ))}
        </ol>
      </nav>
      <SlideView slide={slide} index={shown} total={slides.length} />
    </div>
  );
}
