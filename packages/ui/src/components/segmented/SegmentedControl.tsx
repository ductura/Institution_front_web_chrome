"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

import styles from "./SegmentedControl.module.css";

export type SegmentedOption = {
  readonly value: string;
  readonly label: ReactNode;
  /** Name for assistive technology when `label` is shortened on a narrow screen. */
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
  /** Why the option is disabled, or what it does, as a tooltip. */
  readonly title?: string;
  /** The option leads to another page: it is drawn as a link, not a button. */
  readonly href?: string;
};

export type SegmentedControlProps = {
  /** The group's name for assistive technology. */
  readonly label: string;
  readonly options: readonly SegmentedOption[];
  /** The value pressed now; null when none is. */
  readonly value: string | null;
  readonly onChange?: (value: string) => void;
  readonly className?: string;
  /**
   * The pressed pill slides to the new choice instead of jumping (Daniel 3 Dec 2026, K1).
   * Off by default, so the editor, drawn as its prototype, keeps the plain switch.
   */
  readonly slide?: boolean;
};

/**
 * The glass switch (public landing page, 25 Nov 2026; editor top bar:
 * "Pisanje / Kako vidi nastavnik"): a faint pill holding buttons, the pressed
 * one a brighter pill in full ink, so the choice shows in lightness. Each button
 * carries `aria-pressed`; none is a tab, because the choice does not swap panels.
 * With `slide`, one pad under the buttons moves to the pressed one.
 */
export function SegmentedControl({ label, options, value, onChange, className, slide = false }: SegmentedControlProps) {
  const group = useRef<HTMLDivElement>(null);

  // A label can move the selected button without changing the container width.
  const layout = slide ? JSON.stringify(options.map(o => [o.value, o.href !== undefined && !o.disabled])) : "";
  useLayoutEffect(() => {
    const root = group.current;
    if (!root) return;
    if (!slide) {
      root.removeAttribute("data-slide");
      return;
    }
    let previous = "";
    const place = () => {
      const on = root.querySelector<HTMLElement>('button[aria-pressed="true"]');
      if (on === null) {
        root.removeAttribute("data-slide");
        return;
      }
      // Read the entire box before touching styles to avoid repeated synchronous layout.
      const { offsetLeft: x, offsetWidth: w, offsetTop: y, offsetHeight: h } = on;
      const box = [x, w, y, h].join(",");
      if (box === previous) return;
      previous = box;
      // The first placing is not animated: the pad appears where the choice already is; every later one slides.
      root.setAttribute("data-slide", root.hasAttribute("data-slide") ? "on" : "set");
      root.style.setProperty("--pad-x", `${x}px`);
      root.style.setProperty("--pad-w", `${w}px`);
      // A switch that wraps onto a second row (the notification views on a narrow screen): the pad follows it down.
      root.style.setProperty("--pad-y", `${y}px`);
      root.style.setProperty("--pad-h", `${h}px`);
    };
    place();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(place);
    watch.observe(root);
    root.querySelectorAll(":scope > button, :scope > a").forEach(item => watch.observe(item));
    return () => watch.disconnect();
  }, [slide, value, layout]);

  return (
    <div ref={group} role="group" aria-label={label} className={[styles.seg, className].filter(Boolean).join(" ")}>
      {slide ? <span className={styles.pad} aria-hidden="true" /> : null}
      {options.map((option) => option.href !== undefined && !option.disabled ? (
        <a key={option.value} href={option.href} aria-label={option.ariaLabel} title={option.title}>{option.label}</a>
      ) : (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          aria-label={option.ariaLabel}
          disabled={option.disabled}
          title={option.title}
          onClick={() => onChange?.(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
