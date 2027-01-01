"use client";

// Where the replay's sheet stands, and what only the replay draws on it (moved out of ReplayPage, REP-1). The sheet itself is shared.
import { useMemo, type ComponentProps, type CSSProperties, type ReactNode, type Ref } from "react";

import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { PaperSheet } from "../../shared/work-paper/PaperSheet";
import { hasImportedText, type SheetLook } from "../../shared/work-paper/SheetBlock";
import display from "./Display.module.css";
import { importState } from "./import-state";
import { importStateMessages } from "./import-state.messages.hr";
import { kindMessages } from "./messages.hr";
import { withoutMessages } from "./without.messages.hr";
import styles from "./Replay.module.css";
import stageStyles from "./Stage.module.css";

const LOOK: SheetLook = {
  omissionLabel: withoutMessages.omission,
  caption: styles.caption, typed: styles.typed, replaced: styles.replaced, pasted: styles.pasted, gone: styles.gone, caret: styles.caret,
  changeNo: display.changeNo, jumpToChange: kindMessages.jumpToChange,
};

const WITH_IMPORT: SheetLook = {
  ...LOOK,
  importLabel: { start: "Početak teksta s oznakom uvoza. ", end: " Kraj teksta s oznakom uvoza." },
};
const importNote = "Isprekidano podcrtani tekst nosi oznaku uvoza. Oznaka ne govori kako je nastao prije uvoza.";

/** The scrolling region the sheet stands in; the page follows the writing inside it. */
export function Stage({ stageRef, folio, children, style, previewLabel }: {
  stageRef: Ref<HTMLDivElement>;
  /** In the hypothetical view paragraph controls are absent. Make the scroll area reachable directly. */
  previewLabel?: string;
  /** The text size (`--tz`) goes here, on the sheet's region only, so the panel's own text is not scaled (REP-5). */
  style?: CSSProperties;
  /** The folio line above the sheet, "kind ── title"; shown only when the work's data is there. */
  folio?: { kind: string; title: string } | null; children: ReactNode;
}) {
  return (
    <div className={`${styles.stage} ${stageStyles.stage}`} ref={stageRef} style={style}
      onKeyDown={e => {
        // Leave native scrolling on the focused preview to the browser. Escape and Tab still belong to the window.
        if (previewLabel && e.target === e.currentTarget && ["Home", "End", "PageUp", "PageDown", "ArrowUp", "ArrowDown", " ", "Spacebar"].includes(e.key)) e.stopPropagation();
      }}
      {...(previewLabel ? { tabIndex: 0, role: "region", "aria-label": previewLabel } : {})}>
      <div className={`${styles.sheetCol} ${manuscript.frame}`}>
        {folio != null && (
          <p className={stageStyles.folio}>
            <span>{folio.kind}</span>
            <span className={stageStyles.rule} aria-hidden="true" />
            <span className={stageStyles.folioTitle}>{folio.title}</span>
          </p>
        )}
        <div className={stageStyles.pagewrap} data-work-scroll="">{children}</div>
      </div>
    </div>
  );
}

/** The writing as it stood at the change shown. */
export function Text({ record, ...props }: Omit<ComponentProps<typeof PaperSheet>, "label" | "look" | "gone"> & {
  /** The record behind the sheet and the change it shows; without it no element is labelled. */
  record?: { readonly history: (id: string) => readonly ParagraphHistoryEntry[]; readonly step: number } | undefined;
}) {
  // Only the actual sheet. A comparison or a hypothetical projection can also contain removed words.
  const { nodes, omitted, whole, highlights, caption } = props;
  const marked = useMemo(() => !whole && !highlights && caption === undefined
    && nodes.some(node => !omitted?.has(node.id) && hasImportedText(node)), [nodes, omitted, whole, highlights, caption]);
  const blockNote: SheetLook["blockNote"] = record && !whole && !highlights && caption === undefined ? node => {
    const state = importState(record.history(node.id), hasImportedText(node), record.step);
    return state === null ? undefined : importStateMessages[state];
  } : undefined;
  return <PaperSheet {...props} label={messagesHr.replay.sheetLabel} look={{ ...(marked ? WITH_IMPORT : LOOK), ...(blockNote && { blockNote }) }}
    {...(marked ? { caption: importNote } : {})} />;
}
