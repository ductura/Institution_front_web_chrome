import { DiffView } from "@ductura/ui";
import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { CommentThread } from "@/client/comments";
import { blockText, commentBlocks, type LiveBlock, type LiveTextDocument } from "@/components/teacher/comment-place";
import type { TextAnchor } from "@/domain/collaboration";
import { readEarlierPlace, type EarlierPlace } from "../../editor/comments/earlier-place";
import { wordDiff } from "../n11/model";
import s from "./change.module.css";

type ReviewText = {
  documentId: string;
  edition: number | "live";
  blocks: ReadonlyMap<string, LiveBlock>;
};
const TextContext = createContext<ReviewText | null>(null);

export function ReviewTextProvider({ documentId, doc, edition, children }: {
  documentId: string; doc?: LiveTextDocument | null; edition: number | "live" | null; children: ReactNode;
}) {
  const value = useMemo<ReviewText | null>(() => doc && edition !== null ? {
    documentId, edition, blocks: new Map(commentBlocks(doc).map(block => [block.id, block])),
  } : null, [doc, documentId, edition]);
  return <TextContext.Provider value={value}>{children}</TextContext.Provider>;
}

export function CommentChange({ thread }: { thread: CommentThread }) {
  const review = useContext(TextContext);
  const { anchor, revision } = thread;
  if (!review || !anchor || revision === null || thread.comments[0]?.role !== "teacher" ||
      !thread.comments[0].body || (review.edition !== "live" && review.edition <= revision)) return null;
  // A rewritten quote may no longer resolve. Only the original block id can link the paragraphs.
  return <Disclosure key={JSON.stringify([review.documentId, review.edition, thread.id, revision, anchor])}
    review={review} revision={revision} anchor={anchor} />;
}

function Disclosure({ review, revision, anchor }: { review: ReviewText; revision: number; anchor: TextAnchor }) {
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<EarlierPlace | null>(null);
  const [loading, setLoading] = useState(false);
  const block = review.blocks.get(anchor.nodeId);
  async function load() {
    if (loading || !block) return;
    setLoading(true);
    setResult(await readEarlierPlace(review.documentId, anchor, revision));
    setLoading(false);
  }
  return <div className={s.change} data-comment-change="">
    <button type="button" aria-expanded={open} onClick={(event) => {
      const button = event.currentTarget;
      if (!open && button.getBoundingClientRect().bottom > window.innerHeight * .55) {
        requestAnimationFrame(() => button.scrollIntoView({ block: "start" }));
      }
      if (!open && !result) void load();
      setOpen(!open);
    }}>{open ? "Sakrij usporedbu" : "Usporedi odlomak"}<span aria-hidden="true">{open ? "−" : "+"}</span></button>
    {open && <div className={s.body}>
      <strong>V{revision} → {review.edition === "live" ? "prikazani tekst" : "V" + review.edition}</strong>
      <p>Uz komentar „{anchor.quote}”</p>
      {!block ? <p role="status">U prikazanom tekstu nema odlomka s istom oznakom.</p> :
        loading ? <p role="status">Učitavam odlomak…</p> :
        result?.kind === "found" ? <Passage original={result} current={blockText(block)} /> :
        <>
          <p role="status">{result?.kind === "notInVersion" ? "Navod nije pronađen u ranijoj verziji." :
            "Ranija verzija nije dostupna za usporedbu."}</p>
          <button type="button" onClick={load}>Pokušaj ponovno</button>
        </>}
    </div>}
  </div>;
}

// Only narrow the diff when both sides of the original selection are intact.
// The student's reply is free text and is never used to locate the passage.
function Passage({ original, current }: { original: Extract<EarlierPlace, { kind: "found" }>; current: string }) {
  const [whole, setWhole] = useState(false);
  const { before, quote, after } = original;
  const paragraph = before + quote + after;
  if (paragraph === current || (!before && !after)) return <Changes before={paragraph} after={current} />;

  const end = current.length - after.length;
  if (end < before.length || !current.startsWith(before) || !current.endsWith(after)) {
    return <>
      <p>{current.includes(quote) ? "Izvorni navod postoji u odlomku. Prikazane su sve izmjene odlomka." :
        "Granice navoda nisu jasne. Prikazane su sve izmjene odlomka."}</p>
      <Changes before={paragraph} after={current} />
    </>;
  }
  const replacement = current.slice(before.length, end);
  return <>
    <strong>{whole ? "Cijeli odlomak" : replacement ? "Na mjestu navoda" : "Navod je uklonjen"}</strong>
    <Changes before={whole ? paragraph : quote} after={whole ? current : replacement} />
    <button type="button" onClick={() => setWhole(!whole)}>{whole ? "Prikaži samo izmjenu" : "Prikaži cijeli odlomak"}</button>
  </>;
}

function Changes({ before, after }: { before: string; after: string }) {
  const parts = useMemo(() => before === after ? null : wordDiff(before, after), [before, after]);
  if (before === after) return <p role="status">Tekst odlomka nije se promijenio.</p>;
  return parts ? <DiffView parts={parts} /> : <>
    <p>Odlomak je predug za označavanje pojedinih izmjena.</p>
    <strong>Prije</strong><p>{before}</p><strong>Poslije</strong><p>{after}</p>
  </>;
}
