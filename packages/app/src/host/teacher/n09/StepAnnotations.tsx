import { useSheetLayers } from "./replay-layers";
import type { StepComment } from "./replay-comments";
import { SheetLayerToggles } from "./SheetLayerToggles";
import { sheetLayerMessages as m } from "./sheet-layers.messages.hr";
import css from "./StepAnnotations.module.css";

/** R-74 and R-170: the comments and the declaration of the shown step, and how many a turned-off layer hides. */
export function StepAnnotations({ state, rows, declarations, n, onOpen, onSeek }: {
  state: "ready" | "loading" | "failed";
  rows: readonly StepComment[];
  /** The steps a confirmed declaration stands at; null while they are being read. */
  declarations: readonly number[] | null;
  n: number;
  /** The first opening asks the page to read what only this list needs. */
  onOpen: () => void;
  onSeek: (step: number) => void;
}) {
  const shown = useSheetLayers();
  const reached = declarations?.filter(step => step <= n) ?? [];
  return <details className={css.block} data-step-annotations="" onToggle={event => { if (event.currentTarget.open) onOpen(); }}>
    <summary>{m.title}</summary>
    <SheetLayerToggles />
    {state !== "ready" ? <div className={css.line}>{state === "loading" ? m.loading : m.unavailable}</div>
      : !shown.comments ? <div className={css.line}>{m.hiddenComments(rows.length)}</div>
        : rows.length === 0 ? <div className={css.line}>{m.none}</div>
          : <ol aria-label={m.layer.comments}>{rows.map(({ thread, placed }) => <li key={thread.id}>
            {thread.comments.slice(0, 1).map(comment => <div key={comment.id} className={css.line}>
              <strong>{comment.role === "teacher" ? m.teacher : m.student}</strong>{" — "}{comment.body ?? m.deleted}</div>)}
            <div className={css.line + " " + css.place}>{placed ? m.onSheet : m.unknownPlace}</div>
          </li>)}</ol>}
    {!shown.declaration ? <div className={css.line}>{m.hiddenDeclaration}</div>
      : declarations === null ? <div className={css.line}>{m.loading}</div>
        : declarations.length === 0 ? <div className={css.line}>{m.declarationUnknown}</div>
          : reached.length === 0 ? <div className={css.line}>{m.declarationLater}</div>
            : reached.map(step => <div key={step} className={css.line}><button type="button" onClick={() => onSeek(step)}>{m.declaredAt(step)}</button></div>)}
  </details>;
}
