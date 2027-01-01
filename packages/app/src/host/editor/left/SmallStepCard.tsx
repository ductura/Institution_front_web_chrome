"use client";

// V22: the card under "Zapelo je? Mali korak". One step at a time; it suggests and never writes.
import { useState } from "react";

import type { Editor } from "@tiptap/core";

import { jumpTo } from "@/components/editor/crossref/jump-trail";
import { closeDrawer } from "@/components/editor/layout-prefs/open-panel";
import { smallSteps, type SmallStepInput } from "./small-step";
import { smallStepHr as t } from "./small-step.hr";
import styles from "./ChapterCoach.module.css";

export default function SmallStepCard({ editor, input }: { editor: Editor; input: SmallStepInput }) {
  const [at, setAt] = useState(0);
  const steps = smallSteps(editor.state.doc, input);
  const step = steps[at % steps.length]!;
  const pos = step.pos;
  return (
    <div className={styles.step} role="group" aria-label={t.label} data-small-step="">
      <p aria-live="polite">{step.text}</p>
      <div>
        {pos !== undefined && <button type="button" data-bare="" className={styles.link} onClick={() => { closeDrawer(); jumpTo(editor, pos); }}>{t.show}</button>}
        {steps.length > 1 && <button type="button" data-bare="" className={styles.link} onClick={() => setAt(at + 1)}>{t.another}</button>}
      </div>
    </div>
  );
}
