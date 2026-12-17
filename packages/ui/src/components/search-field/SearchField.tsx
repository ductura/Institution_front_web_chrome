"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";

import { searchFieldHr as t } from "./messages.hr";
import { stepActive } from "./search-field-logic";
import styles from "./SearchField.module.css";

export type SearchFieldSize = "medium" | "compact" | "large";

export type SearchFieldItem = {
  id: string;
  label: ReactNode;
  /** Quiet text at the end of the row (a course, a date). */
  detail?: ReactNode;
  /** Decorative icon at the start of the row. */
  icon?: ReactNode;
};

export type SearchFieldGroup = {
  id: string;
  /** Heading of the group; also its accessible name. */
  title?: string;
  items: readonly SearchFieldItem[];
};

export type SearchFieldProps = {
  /** Accessible name of the field; also the placeholder unless `placeholder` is given. */
  label: string;
  placeholder?: string;
  /** medium (default): 44 px; compact: only the magnifier until opened; large: 60 px, centred. */
  size?: SearchFieldSize;
  /** Controlled value. Leave out (with `defaultValue`) to let the field keep it, e.g. in a GET form. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  maxLength?: number;
  disabled?: boolean;
  autoFocus?: boolean;
  className?: string;
  /** Ref of the input element. */
  inputRef?: Ref<HTMLInputElement>;
  /** Number of hits, shown at the end of the field while there is a query. */
  resultCount?: number;
  /** Text of the number, e.g. (n) => hrCount(n, ["zadatak", "zadatka", "zadataka"]). Defaults to the bare number. */
  countText?: (count: number) => string;
  /** Turns the field into a combobox with a panel of suggestions; the caller decides what the groups hold. */
  suggestions?: readonly SearchFieldGroup[];
  suggestionsLabel?: string;
  /** Shown in the panel when it is open and there are no options (e.g. "Nema zadatka"). */
  emptyText?: string;
  /** A quiet action under mptyText when there is no hit (e.g. enrol the course by its code). Needs mptyText. */
  emptyAction?: { label: string; onSelect: () => void };
  onSelectSuggestion?: (item: SearchFieldItem, group: SearchFieldGroup) => void;
  /** Panel hangs from the right edge of the field (for a field at the end of a bar). */
  panelAlign?: "start" | "end";
  /** The field takes the width of its container and the panel opens in the flow below it (dialogs, forms). */
  fill?: boolean;
  /** Enter chooses the first option when none is highlighted. */
  enterChoosesFirst?: boolean;
  openLabel?: string;
  clearLabel?: string;
};

/* Phosphor Light 2.1.1 (MIT, Copyright (c) 2023 Phosphor Icons): magnifying-glass and x, drawn on 256 px. */
function Glass() {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <path d="M228.24,219.76l-51.38-51.38a86.15,86.15,0,1,0-8.48,8.48l51.38,51.38a6,6,0,0,0,8.48-8.48ZM38,112a74,74,0,1,1,74,74A74.09,74.09,0,0,1,38,112Z" />
    </svg>
  );
}
function Cross() {
  return (
    <svg viewBox="0 0 256 256" aria-hidden="true" focusable="false">
      <path d="M204.24,195.76a6,6,0,1,1-8.48,8.48L128,136.49,60.24,204.24a6,6,0,0,1-8.48-8.48L119.51,128,51.76,60.24a6,6,0,0,1,8.48-8.48L128,119.51l67.76-67.75a6,6,0,0,1,8.48,8.48L136.49,128Z" />
    </svg>
  );
}

/**
 * The one search field of the app (VIZ-TRAZILICA-STAKLO): sunken glass, a stronger edge and a slight
 * widening in focus, the number of hits at the end, a clear button, optional suggestions panel.
 * Escape clears the query, a second Escape closes the panel (and, compact, the field). No shortcut key.
 */
export function SearchField({
  label, placeholder, size = "medium", value, defaultValue = "", onChange, name, maxLength, disabled = false, autoFocus,
  className, inputRef, resultCount, countText = String, suggestions, suggestionsLabel = t.suggestions, emptyText, emptyAction,
  onSelectSuggestion, panelAlign = "start", fill = false, enterChoosesFirst = false, openLabel = t.open, clearLabel = t.clear,
}: SearchFieldProps) {
  const id = useId();
  const panelId = `${id}-panel`;
  const lens = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const skipOpen = useRef(false);
  const [inner, setInner] = useState(defaultValue);
  const [opened, setOpened] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const text = value ?? inner;
  const compact = size === "compact";
  const expanded = !compact || opened || text !== "";
  const hasPanel = suggestions !== undefined;
  const flat = (suggestions ?? []).flatMap((group) => group.items.map((item) => ({ item, group })));
  const active = activeIndex < flat.length ? activeIndex : -1;
  const showPanel = hasPanel && panelOpen && expanded && (flat.length > 0 || Boolean(emptyText));
  const hasCount = resultCount !== undefined && text !== "";

  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = panel.current;
    const field = input.current?.parentElement;
    const viewport = window.visualViewport;
    if (!showPanel || !list || !field || !viewport) return;
    // A phone keyboard can shrink the visible area without resizing the page.
    const place = (event?: Event) => {
      if (window.innerWidth > 640 || event?.target === list) return;
      const rect = field.getBoundingClientRect();
      const zoom = field.offsetHeight ? rect.height / field.offsetHeight || 1 : 1;
      const above = (rect.top - viewport.offsetTop) / zoom;
      const below = (viewport.offsetTop + viewport.height - rect.bottom) / zoom;
      const flip = !fill && below < 160 && above > below;
      list.toggleAttribute("data-above", flip);
      list.style.setProperty("--sf-space", Math.max(64, (flip ? above : below) - 14) + "px");
    };
    place();
    viewport.addEventListener("resize", place);
    viewport.addEventListener("scroll", place);
    window.addEventListener("scroll", place, true);
    return () => {
      viewport.removeEventListener("resize", place);
      viewport.removeEventListener("scroll", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [showPanel, fill]);

  const selected = useRef<HTMLDivElement>(null);
  const reveal = useRef(false);
  useLayoutEffect(() => {
    if (reveal.current) selected.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    reveal.current = false;
  }, [active, showPanel]);

  function setText(next: string) {
    if (value === undefined) setInner(next);
    setActiveIndex(-1);
    onChange?.(next);
  }

  function bindInput(node: HTMLInputElement | null) {
    input.current = node;
    if (typeof inputRef === "function") inputRef(node);
    else if (inputRef) (inputRef as { current: HTMLInputElement | null }).current = node;
  }

  function close(focusLens: boolean) {
    setOpened(false);
    setPanelOpen(false);
    if (focusLens) lens.current?.focus();
  }

  function choose(index: number) {
    const entry = flat[index];
    if (!entry) return;
    setPanelOpen(false);
    setActiveIndex(-1);
    onSelectSuggestion?.(entry.item, entry.group);
    input.current?.focus();
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Escape") {
      if (text !== "") {
        event.preventDefault();
        event.stopPropagation();
        setText("");
      } else if (showPanel) {
        event.preventDefault();
        event.stopPropagation();
        setPanelOpen(false);
      } else if (compact && opened) {
        event.preventDefault();
        event.stopPropagation();
        close(true);
      }
      return;
    }
    if (!hasPanel) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && flat.length > 0) {
      event.preventDefault();
      setPanelOpen(true);
      reveal.current = !showPanel || flat.length > 1 || active < 0;
      setActiveIndex(stepActive(active, flat.length, event.key === "ArrowDown" ? 1 : -1));
    } else if (event.key === "Enter" && showPanel && (active >= 0 || enterChoosesFirst)) {
      event.preventDefault();
      choose(Math.max(0, active));
    }
  }

  function openCompact() {
    setOpened(true);
    // The input is inert until it is open; focus it once the state has landed.
    requestAnimationFrame(() => input.current?.focus());
  }

  let optionIndex = -1;
  const rootClass = [styles.root, className].filter(Boolean).join(" ");

  return (
    <div className={rootClass} data-size={size} data-open={expanded || undefined} data-has-text={text !== "" || undefined}
      data-panel-open={showPanel || undefined} data-align={panelAlign} data-fill={fill || undefined} data-disabled={disabled || undefined}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        setPanelOpen(false);
        if (compact && text === "") setOpened(false);
      }}>
      <div className={styles.field}>
        {compact ? (
          <button ref={lens} type="button" className={styles.lens} aria-label={openLabel} aria-expanded={expanded}
            disabled={disabled}
            onClick={() => { if (!expanded) openCompact(); else if (text === "") close(false); else input.current?.focus(); }}>
            <Glass />
          </button>
        ) : <span className={styles.icon}><Glass /></span>}
        <input ref={bindInput} type="search" className={styles.input} value={text} name={name} maxLength={maxLength}
          placeholder={placeholder ?? (label || t.placeholder)} aria-label={label} autoComplete="off" spellCheck={false}
          disabled={disabled} autoFocus={autoFocus} inert={compact && !expanded ? true : undefined}
          role={hasPanel ? "combobox" : undefined}
          aria-expanded={hasPanel ? showPanel : undefined}
          aria-controls={hasPanel && showPanel ? panelId : undefined}
          aria-autocomplete={hasPanel ? "list" : undefined}
          aria-activedescendant={showPanel && active >= 0 ? `${id}-o${active}` : undefined}
          onChange={(event) => { setText(event.currentTarget.value); setPanelOpen(true); }}
          onFocus={() => { if (skipOpen.current) skipOpen.current = false; else setPanelOpen(true); }}
          onKeyDown={keyDown} />
        <span className={styles.count} aria-live="polite">{hasCount ? countText(resultCount) : ""}</span>
        <button type="button" className={styles.clear} aria-label={clearLabel} tabIndex={-1} disabled={disabled || text === ""}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => { setText(""); input.current?.focus(); }}>
          <Cross />
        </button>
      </div>
      {showPanel && (
        <div ref={panel} id={panelId} className={styles.panel} role={flat.length === 0 && emptyAction ? "group" : "listbox"} aria-label={suggestionsLabel}
          onMouseDown={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            setPanelOpen(false);
            skipOpen.current = true;
            input.current?.focus();
            skipOpen.current = false;
          }}>
          {flat.length === 0 ? <p className={emptyAction ? `${styles.empty} ${styles.emptyWithAction}` : styles.empty}>{emptyText}</p> : null}
          {flat.length === 0 && emptyAction ? (
            <button type="button" className={styles.emptyAction}
              onClick={() => { setPanelOpen(false); emptyAction.onSelect(); }}>{emptyAction.label}</button>
          ) : null}
          {(suggestions ?? []).map((group) => (
            group.items.length === 0 ? null : (
              <div key={group.id} role="group" aria-label={group.title}>
                {group.title ? <div className={styles.heading} aria-hidden="true">{group.title}</div> : null}
                {group.items.map((item) => {
                  optionIndex += 1;
                  const index = optionIndex;
                  return (
                    <div key={item.id} id={`${id}-o${index}`} role="option" className={styles.option}
                      ref={index === active ? selected : undefined} aria-selected={index === active}
                      onMouseMove={() => { if (index !== active) setActiveIndex(index); }}
                      onClick={() => choose(index)}>
                      {item.icon ? <span className={styles.optionIcon} aria-hidden="true">{item.icon}</span> : null}
                      <span className={styles.optionLabel}>{item.label}</span>
                      {item.detail ? <small className={styles.detail}>{item.detail}</small> : null}
                    </div>
                  );
                })}
              </div>
            )
          ))}
        </div>
      )}
    </div>
  );
}
