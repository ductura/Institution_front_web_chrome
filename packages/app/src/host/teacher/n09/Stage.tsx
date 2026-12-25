"use client";

// Where the replay's sheet stands, and what only the replay draws on it (moved out of ReplayPage, REP-1). The sheet itself is shared.
import type { ComponentProps, CSSProperties, ReactNode, Ref } from "react";

import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { PaperSheet } from "../../shared/work-paper/PaperSheet";
import type { SheetLook } from "../../shared/work-paper/SheetBlock";
import display from "./Display.module.css";
import { kindMessages } from "./messages.hr";
import styles from "./Replay.module.css";
import stageStyles from "./Stage.module.css";

const LOOK: SheetLook = {
  caption: styles.caption, typed: styles.typed, replaced: styles.replaced, pasted: styles.pasted, gone: styles.gone, caret: styles.caret,
  changeNo: display.changeNo, jumpToChange: kindMessages.jumpToChange,
};

/** The scrolling region the sheet stands in; the page follows the writing inside it. */
export function Stage({ stageRef, folio, children, style }: {
  stageRef: Ref<HTMLDivElement>;
  /** The text size (`--tz`) goes here, on the sheet's region only, so the panel's own text is not scaled (REP-5). */
  style?: CSSProperties;
  /** The folio line above the sheet, "kind ── title"; shown only when the work's data is there. */
  folio?: { kind: string; title: string } | null; children: ReactNode;
}) {
  return (
    <div className={`${styles.stage} ${stageStyles.stage}`} ref={stageRef} style={style}>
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
export function Text(props: Omit<ComponentProps<typeof PaperSheet>, "label" | "look" | "gone">) {
  return <PaperSheet {...props} label={messagesHr.replay.sheetLabel} look={LOOK} />;
}
