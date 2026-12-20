// ED-OGL-4: the sample's markup helpers (public/ogledni-rad/workspace.js: note, entry, footer, infoBox), as components with the
// same structure: note = p.note > svg(Info, 15) + text; entry = button.entry > svg + span(b, small) + svg(ChevronRight, 15);
// footer = div.foot > button.quiet ("Odustani") + button.primary (icon first, then the label).
import type { ButtonHTMLAttributes, ReactNode } from "react";

import styles from "./ogl-dialog.module.css";
import { Icon, type GlyphName } from "./sample-icons";

export function Note({ children }: { children: ReactNode }) {
  return <p className={styles.note}><Icon name="Info" size={15} />{children}</p>;
}

export function Entry({ icon, title, small, ...rest }: { icon: GlyphName; title: ReactNode; small?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={styles.entry} {...rest}>
      <Icon name={icon} />
      <span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      <Icon name="ChevronRight" size={15} />
    </button>
  );
}

export function InfoBox({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return <div className={styles.infoBox}><b>{title}</b>{children}</div>;
}

/** The sample's footer(act, text, icon, back, label = "Odustani"); `extra` sits before "Odustani" for the dialog's own quiet actions. */
export function Foot({ cancel, onCancel, label, icon, onPrimary, disabled, extra }: {
  cancel: string; onCancel: () => void; label: ReactNode; icon: GlyphName; onPrimary: () => void; disabled?: boolean; extra?: ReactNode;
}) {
  return (
    <div className={styles.foot}>
      {extra}
      <button type="button" className={styles.quiet} onClick={onCancel}>{cancel}</button>
      <button type="button" className={styles.primary} disabled={disabled} onClick={onPrimary}><Icon name={icon} />{label}</button>
    </div>
  );
}

export function Quiet({ icon, children, ...rest }: { icon?: GlyphName; children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={styles.quiet} {...rest}>{icon ? <Icon name={icon} /> : null}{children}</button>;
}
