"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";

import {
  DOCUMENT_COLOR_HEX, isDocumentColor, isUnderlineStyle, textColorCss, underlineCss, UNDERLINE_STYLES,
} from "../../../../../editor-core/src/document/document/schema";
import type { DocumentColor } from "../../../../../editor-core/src/document/document/layout-v5";
import { paragraphSpacingHr } from "../ogl-naredbe-a/paragraph-spacing.messages.hr";
import { textLookHr as t } from "./text-look.messages.hr";
import { lastTextColor, setTextColor, setUnderline } from "./text-look";

export type TextLook = "underline" | "color";
const COLORS = Object.keys(DOCUMENT_COLOR_HEX) as DocumentColor[];
const NAMES: Record<DocumentColor, string> = paragraphSpacingHr.colors;

function Swatches({ current, onPick }: { current: DocumentColor | null; onPick: (color: DocumentColor) => void }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, margin: "6px 0" }}>
      {COLORS.map((color) => (
        <button key={color} type="button" title={NAMES[color]} aria-label={NAMES[color]} aria-pressed={current === color}
          onClick={() => onPick(color)}
          className="text-look-swatch" style={{ color: textColorCss(color), background: "var(--paper, transparent)", padding: 0,
            border: current === color ? "2px solid currentColor" : "1px solid var(--rule)", borderRadius: 4, fontWeight: 600 }}>
          Aa
        </button>
      ))}
    </div>
  );
}

/** The window of one of the two looks; picking applies it to the selection and closes. */
export function TextLookDialog({ look, editor, version, onClose }: {
  look: TextLook | null; editor: Editor | null; version: number | undefined; onClose: () => void;
}) {
  return (
    <Dialog sheet open={look !== null} title={look === "color" ? t.colorTitle : t.underlineTitle} onClose={onClose}>
      {look !== null && editor && <TextLookFields look={look} editor={editor} version={version} onDone={onClose} />}
    </Dialog>
  );
}

function TextLookFields({ look, editor, version, onDone }: { look: TextLook; editor: Editor; version: number | undefined; onDone: () => void }) {
  const marked = editor.getAttributes("underlineStyle") as { style?: unknown; color?: unknown };
  const [lineColor, setLineColor] = useState<DocumentColor | null>(isDocumentColor(marked.color) ? marked.color : null);
  const textColor = editor.getAttributes("textColor").color as unknown;
  const current = isDocumentColor(textColor) ? textColor : null;
  const last = lastTextColor();
  const done = (write: () => void) => { onDone(); write(); };

  if (look === "color") {
    return (
      <div role="group" aria-label={t.colorTitle}>
        {last && <Button tone="quiet" onClick={() => done(() => setTextColor(editor, last, version))}>
          <span aria-hidden="true" style={{ color: textColorCss(last), fontWeight: 600 }}>Aa </span>{t.lastColorOf(NAMES[last])}
        </Button>}
        <Swatches current={current} onPick={(color) => done(() => setTextColor(editor, color, version))} />
        <Button tone="quiet" onClick={() => done(() => setTextColor(editor, null, version))}>{t.removeColor}</Button>
      </div>
    );
  }
  const plain = editor.isActive("underline");
  return (
    <div role="group" aria-label={t.underlineTitle}>
      <p style={{ margin: 0 }}>{t.lineColor}</p>
      <Button tone="quiet" aria-pressed={lineColor === null} onClick={() => setLineColor(null)}>{t.sameAsText}</Button>
      <Swatches current={lineColor} onPick={setLineColor} />
      <div style={{ display: "grid", gap: 4 }}>
        {UNDERLINE_STYLES.map((style) => (
          <Button key={style} tone="quiet"
            aria-pressed={style === "single" && plain ? true : isUnderlineStyle(marked.style) && marked.style === style}
            onClick={() => done(() => setUnderline(editor, { style, color: lineColor }, version))}>
            <span style={underlineCss(style, lineColor)}>{t.styles[style]}</span>
          </Button>
        ))}
      </div>
      <Button tone="quiet" onClick={() => done(() => setUnderline(editor, null, version))}>{t.removeUnderline}</Button>
    </div>
  );
}
