// ED-OGL-6: the sample editor's markup helpers (public/ogledni-rad/workspace.js svg, note, entry, infoBox, empty, footer) as
// components with the same structure. The same approach as ED-OGL-4's shell/sample-parts.tsx; one layer later (to consolidate).
//   svg(k, size)  = svg.icon 24 grid, stroke 1.75, aria-hidden
//   note(t)       = p.note > svg(Info, 15) + text
//   entry(...)    = button.entry > svg + span(b, small) + svg(ChevronRight, 15); without an icon only the text
//   infoBox(t, b) = div.infoBox > b + p
//   empty(t)      = div.empty
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

import { OGL_GLYPHS, type OglGlyph } from "./glyphs";
import styles from "./ogl-dialog.module.css";

export { styles as oglStyles };

/** The hidden mark that lets the sample's colours apply to this dialog only (ogl-dialog.module.css .scope). */
export function OglScope() {
  return <span className={styles.scope} hidden aria-hidden="true" />;
}

export function OglIcon({ name, size = 18 }: { name: OglGlyph; size?: number }) {
  return (
    <svg className={styles.icon} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: OGL_GLYPHS[name] }} />
  );
}

export function OglNote({ children, ...rest }: { children: ReactNode } & Omit<HTMLAttributes<HTMLParagraphElement>, "className">) {
  return <p className={styles.note} {...rest}><OglIcon name="Info" size={15} />{children}</p>;
}

export function OglEntry({ icon, title, small, ...rest }: { icon?: OglGlyph; title: ReactNode; small?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={styles.entry} {...rest}>
      {icon ? <OglIcon name={icon} /> : null}
      <span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      {icon ? <OglIcon name="ChevronRight" size={15} /> : null}
    </button>
  );
}

export function OglInfoBox({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return <div className={styles.infoBox}><b>{title}</b>{children === undefined || children === null ? null : <p>{children}</p>}</div>;
}

export function OglEmpty({ children }: { children: ReactNode }) {
  return <div className={styles.empty}>{children}</div>;
}
