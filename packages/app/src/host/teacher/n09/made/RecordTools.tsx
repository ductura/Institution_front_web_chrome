import { useState } from "react";
import { LinkArrow } from "@ductura/ui";
import { madeMessages as m } from "./messages.hr";
import styles from "./RecordTools.module.css";

export function RecordTools({ compare, search }: {
  compare: ((from: HTMLElement) => void) | null;
  search: (from: HTMLElement, query: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [field, setField] = useState<HTMLInputElement | null>(null);
  return (
    <>
      {compare && <button type="button" className="btn secondary" onClick={(event) => compare(event.currentTarget)}>{m.compareTwo}<LinkArrow /></button>}
      <button type="button" className={styles.find} aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
        </svg>
        {m.findShort}
      </button>
      {open && <form className={styles.search} role="search" aria-label={m.find} onSubmit={(event) => {
        event.preventDefault();
        if (field) search(field, field.value.trim());
      }}>
        <input ref={setField} autoFocus type="search" maxLength={160} placeholder={m.find} aria-label={m.find} autoComplete="off" />
        <button type="submit" aria-label={m.search}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" />
          </svg>
        </button>
      </form>}
    </>
  );
}
