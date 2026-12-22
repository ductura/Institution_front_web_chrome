"use client";

// The sample's `entry(a, icon, title, small)`, with the sample's icons that the shared modal file does not carry
// (its glyph list draws nothing for them).
import type { ButtonHTMLAttributes } from "react";

import { OglIcon, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";

const EXTRA_GLYPHS: Record<string, string> = {
  Lightbulb: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
  Pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  PencilLine: '<path d="M13 21h8"/><path d="m15 5 4 4"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  Plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  Waypoints: '<path d="m10.586 5.414-5.172 5.172"/><path d="m18.586 13.414-5.172 5.172"/><path d="M6 12h12"/><circle cx="12" cy="20" r="2"/><circle cx="12" cy="4" r="2"/><circle cx="20" cy="12" r="2"/><circle cx="4" cy="12" r="2"/>',
};

export function OglGlyph({ name, size = 18 }: { name: string; size?: number }) {
  const markup = EXTRA_GLYPHS[name];
  if (!markup) return <OglIcon name={name} size={size} />;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: markup }} />;
}

export function OglRow({ icon, title, small, ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "title"> & { icon: string; title: string; small?: string }) {
  return (
    <button type="button" className={oglStyles.entry} {...rest}>
      <OglGlyph name={icon} />
      <span><b>{title}</b>{small ? <small>{small}</small> : null}</span>
      <OglIcon name="ChevronRight" size={15} />
    </button>
  );
}
