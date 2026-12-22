"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type Ref } from "react";

import { SubmittedIcon as Icon, type SubmittedIconName } from "./SubmittedIcon";

/** The prototype's three readings of a submitted work. */
export type SubmittedMode = "read" | "diff" | "receipt";

export type SubmittedTabItem = { readonly id: string; readonly label: string; readonly icon: SubmittedIconName; readonly count?: number };

export type SubmittedViewProps = {
  readonly mode: SubmittedMode;
  readonly onMode: (mode: SubmittedMode) => void;
  /** The product mark and what it opens. */
  readonly mark: ReactNode;
  readonly onMenu: () => void;
  /** The actions at the right of the top bar. */
  readonly actions?: ReactNode;
  readonly bar: ReactNode;
  /** The sheet: the submitted text, the comparison or the receipt. */
  readonly children: ReactNode;
  readonly sheetClass?: string;
  readonly flowRef?: Ref<HTMLDivElement>;
  /** The submission's own block over the tabs; on a narrow screen it is the panel "Predaja". */
  readonly receipt: ReactNode;
  readonly receiptMore?: ReactNode;
  readonly tabs: readonly SubmittedTabItem[];
  readonly tab: string;
  readonly onTab: (id: string) => void;
  readonly panel: ReactNode;
  readonly foot?: ReactNode;
  readonly railLabel: string;
  readonly railTitle: string;
  /** Reading without the bars and the side panel. */
  readonly full?: boolean;
};

const MODES = [["read", "Cijeli rad", "BookOpen"], ["diff", "Usporedba", "Columns2"], ["receipt", "O predaji", "FileCheck2"]] as const;
const NARROW = "(max-width: 980px)";
const RECEIPT = "info";

/**
 * The frame of a submitted work, shared by the teacher and the student. The elements, their ids, classes and order
 * are the prototype's (docs/uzori/predani-rad/README.md), so its stylesheet applies unchanged; the data comes from the caller.
 */
export default function SubmittedView(props: SubmittedViewProps) {
  const { mode, onMode, mark, onMenu, actions, bar, children, sheetClass, flowRef, receipt, receiptMore, tabs, tab, onTab,
    panel, foot, railLabel, railTitle, full } = props;
  const [shown, setShown] = useState(false);
  const [info, setInfo] = useState(false);
  const rail = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);

  const hide = useCallback(() => {
    setShown(false);
    setInfo(false);
  }, []);
  const show = (id: string) => {
    setInfo(id === RECEIPT);
    if (id !== RECEIPT) onTab(id);
    if (!window.matchMedia(NARROW).matches) return;
    if (!shown) opener.current = document.activeElement as HTMLElement | null;
    setShown(true);
  };

  // Focus moves once the rest of the page is inert, and returns once it is not.
  const was = useRef(false);
  useEffect(() => {
    if (shown) rail.current?.querySelector<HTMLElement>("[data-act=hideAside]")?.focus({ preventScroll: true });
    else if (was.current && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    was.current = shown;
  }, [shown]);

  // A drawer left open must not keep the page inert after the window becomes wide.
  useEffect(() => {
    if (!shown) return;
    const media = window.matchMedia(NARROW);
    const wide = () => { if (!media.matches) hide(); };
    media.addEventListener("change", wide);
    return () => media.removeEventListener("change", wide);
  }, [shown, hide]);

  return (
    <div data-predani-rad="" className={full ? "fr-full" : undefined}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !shown || event.defaultPrevented) return;
        event.preventDefault();
        hide();
      }}>
      <a className="skip" href="#material">Na rad</a>
      <div id="folio">
        <header id="mast" inert={shown}>
          <div className="fr-brand">
            <button type="button" className="fr-logo" aria-label="Izbornik Ducture" title="Izbornik Ducture" onClick={onMenu}>{mark}<span>Ductura</span></button>
            <i /><span>Predani rad</span>
          </div>
          <nav aria-label="Prikazi rada">
            {MODES.map(([id, label, icon]) => (
              <button key={id} type="button" className="fr-nav" aria-current={id === mode ? "page" : undefined} onClick={() => { hide(); onMode(id); }}>
                <Icon name={icon} size={18} />{label}
              </button>
            ))}
          </nav>
          <div className="fr-actions">
            {actions}
            <button type="button" className="icon-btn fr-phone" aria-label="Više mogućnosti" title="Više mogućnosti" onClick={onMenu}><Icon name="Menu" size={21} /></button>
          </div>
        </header>
        <div id="spread">
          <main id="reading" inert={shown}>
            <div id="bar">{bar}</div>
            <div id="flow" ref={flowRef} tabIndex={0} role="region" aria-label="Čitanje rada">
              <article id="material" tabIndex={-1} className={sheetClass ?? "fr-sheet"}>{children}</article>
            </div>
          </main>
          <button type="button" id="veil" aria-label="Zatvori bočni pregled" hidden={!shown} onClick={hide} />
          <aside id="rail" ref={rail} aria-label={railLabel} className={shown ? "shown" : undefined}>
            <div className="fr-phone fr-dhead">
              <b>{info ? "O predaji" : railTitle}</b>
              <button type="button" className="icon-btn" data-act="hideAside" aria-label="Zatvori pregled" title="Zatvori pregled" onClick={hide}><Icon name="X" size={18} /></button>
            </div>
            <div className="fr-wide">{receipt}</div>
            <nav className="fr-side-tabs" aria-label="Pregled rada">
              {tabs.map(({ id, label, count }) => (
                <button key={id} type="button" aria-pressed={!info && id === tab} onClick={() => show(id)}>
                  {label}{count ? <span>{count}</span> : null}
                </button>
              ))}
            </nav>
            <div className="fr-sidebody">{info ? <>{receipt}{receiptMore}</> : panel}</div>
            {foot && <div className="fr-last">{foot}</div>}
          </aside>
        </div>
        <nav id="pocket" aria-label="Alati pregleda" inert={shown}>
          {[...tabs, { id: RECEIPT, label: "Predaja", icon: "FileCheck2" as const }].map(({ id, label, icon }) => (
            <button key={id} type="button" className="fr-navitem" onClick={() => show(id)}><Icon name={icon} size={18} />{label}</button>
          ))}
        </nav>
      </div>
    </div>
  );
}
