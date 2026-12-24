"use client";

// The sheet's own title is where a skica is named, so the name stands in one place. A textarea, because a long title wraps;
// it is one line of text all the same, so Enter goes on to the text and a pasted line break becomes a space.
import { skicaText as t } from "./messages.hr";
import styles from "./Skica.module.css";

export const MAX_TITLE = 200;

export function TitleField({ value, readOnly, onChange, onEnter }: { value: string; readOnly: boolean; onChange: (next: string) => void; onEnter: () => void }) {
  return (
    <span className={styles.title} data-shown={value || t.untitled}>
      <textarea rows={1} aria-label={t.titleLabel} placeholder={t.untitled} maxLength={MAX_TITLE} value={value} readOnly={readOnly} spellCheck
        onChange={(event) => onChange(event.target.value.replace(/\s*\n\s*/g, " "))}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onEnter();
        }} />
    </span>
  );
}
