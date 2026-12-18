"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import css from "./InlineChoice.module.css";

type Props<T extends string> = {
  id?: string;
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  before?: ReactNode;
  after?: ReactNode;
};

/** A short list of choices in the document flow. No measuring or positioning on resize. */
export function InlineChoice<T extends string>({ id, label, value, options, onChange, before, after }: Props<T>) {
  const generated = useId();
  const panel = id ?? generated;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const current = options.find(option => option.value === value)?.label;
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !region.current?.contains(target)) setOpen(false);
    }
    document.addEventListener("click", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  return (
    <div className={css.wrap} data-align={before ? "end" : "start"} onKeyDown={event => {
      if (open && event.key === "Escape" && !event.nativeEvent.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
      {before}
      <div className={css.picker}>
        <button type="button" ref={trigger} className={css.trigger} aria-controls={panel}
          aria-expanded={open} aria-label={label + ": " + current} onClick={() => setOpen(was => !was)}>
          {current}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        <div ref={region} className={css.track} inert={!open} aria-hidden={!open}>
          <div className={css.clip}>
            <div className={css.choices} id={panel} role="group" aria-label={label}>
              {options.map(option => (
                <button key={option.value} type="button" value={option.value} aria-pressed={option.value === value}
                  onClick={() => { onChange(option.value); close(); }}>{option.label}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {after}
    </div>
  );
}
