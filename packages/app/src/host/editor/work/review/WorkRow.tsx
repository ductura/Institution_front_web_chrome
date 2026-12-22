"use client";

// ED-RAD-POPIS: one row of the "Rad" tab as in the ogledni rad (workspace.js `entry`): icon, title, short meta, chevron.
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { OglIcon } from "../../../../../../../src/components/editor/ogl-dialog/parts.tsx";
import type { OglGlyph } from "../../../../../../../src/components/editor/ogl-dialog/glyphs.ts";
import styles from "./Review.module.css";

export function WorkRow({ icon, title, meta, ...rest }: { icon: OglGlyph; title: ReactNode; meta?: ReactNode } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "title">) {
  return (
    <button type="button" className={styles.entry} data-bare="" {...rest}>
      <OglIcon name={icon} />
      <span><b>{title}</b>{meta ? <small>{meta}</small> : null}</span>
      <OglIcon name="ChevronRight" size={15} />
    </button>
  );
}
