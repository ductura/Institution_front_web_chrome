"use client";

/** What can be put into a formula, by tab: drawn shapes, letters and signs, ready formulas. */
import { useId, useRef, type KeyboardEvent } from "react";

import { READY_FORMULAS, SIGN_GROUPS, TABS, isShapeTab, offerTex, offersOf, signsOf, type FormulaTab, type ShapeOffer } from "./catalogue.ts";
import styles from "./FormulaDialog.module.css";
import { FormulaMath } from "./FormulaMath.tsx";
import type { FormulaDialogText } from "./messages.hr.ts";

export type FormulaGalleryProps = {
  tab: FormulaTab;
  t: FormulaDialogText;
  /** Where a tile will go, once there is a formula. */
  into?: string;
  tabRef: (element: HTMLButtonElement | null) => void;
  onTab: (tab: FormulaTab) => void;
  onShape: (offer: ShapeOffer) => void;
  onText: (tex: string) => void;
  onReady: (tex: string) => void;
};

export function FormulaGallery({ tab, t, into, tabRef, onTab, onShape, onText, onReady }: FormulaGalleryProps) {
  const id = useId();
  const list = useRef<HTMLDivElement | null>(null);
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = TABS.indexOf(tab);
    const next = event.key === "ArrowRight" ? (index + 1) % TABS.length
      : event.key === "ArrowLeft" ? (index - 1 + TABS.length) % TABS.length
      : event.key === "Home" ? 0
      : event.key === "End" ? TABS.length - 1
      : null;
    if (next === null) return;
    event.preventDefault();
    onTab(TABS[next]!);
    list.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
  };

  return (
    <div className={styles.gallery}>
      {into ? <p className={styles.label} data-formula-into="">{into}</p> : null}
      <div ref={list} role="tablist" aria-label={t.tabsLabel} className={styles.tabs} onKeyDown={keys}>
        {TABS.map((name) => (
          <button key={name} ref={name === tab ? tabRef : undefined} type="button" role="tab" id={`${id}-${name}`} aria-selected={name === tab}
            aria-controls={`${id}-panel`} tabIndex={name === tab ? 0 : -1} onClick={() => onTab(name)}>
            {t.tabs[name]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} data-formula-tab={tab}>
        {isShapeTab(tab) ? (
          <div className={styles.shapes}>
            {offersOf(tab).map((offer) => (
              <button key={offer.id} type="button" onClick={() => onShape(offer)}>
                <FormulaMath tex={offerTex(offer)} />
                <span>{t.templateNames[offer.id]}</span>
              </button>
            ))}
          </div>
        ) : tab === "ready" ? (
          <div className={styles.ready}>
            {READY_FORMULAS.map(([name, tex]) => (
              <button key={name} type="button" onClick={() => onReady(tex)}>
                <span>{t.readyNames[name]}</span>
                <FormulaMath tex={tex} />
              </button>
            ))}
          </div>
        ) : (
          SIGN_GROUPS.map((group) => (
            <div key={group} role="group" aria-label={t.signGroups[group]} className={styles.signGroup}>
              <span className={styles.label} aria-hidden="true">{t.signGroups[group]}</span>
              <div className={styles.signs}>
                {signsOf(group).map((sign) => (
                  <button key={sign.id} type="button" aria-label={t.signNames[sign.id]} title={t.signNames[sign.id]} onClick={() => onText(sign.tex)}>
                    {sign.sign}
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
