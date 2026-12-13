import { useCallback, useEffect, useState } from "react";
import { Glyph, type GlyphName } from "./glyph";
import { changeLook, readLook, writeLook, type Look, type LookChange, type LookStorage } from "./look";
import { ToolDialog } from "./ToolDialog";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

/**
 * The look of the teacher's reading, kept in the browser (presentational only). `storage` is for tests; the page's
 * own by default.
 */
export function useReadingLook(storage?: LookStorage | null): { look: Look; change: (change: LookChange) => void } {
  const [look, setLook] = useState<Look>(() => readLook(storage));
  const change = useCallback((c: LookChange) => setLook((current) => changeLook(current, c)), []);
  useEffect(() => { writeLook(look, storage); }, [look, storage]);
  return { look, change };
}

function Choice({ icon, label, on, onClick }: { icon: GlyphName; label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={css.type} aria-pressed={on} onClick={onClick}>
      <Glyph name={icon} size={17} />{label}
    </button>
  );
}

export type ReadingSettingsProps = {
  readonly look: Look;
  readonly onChange: (change: LookChange) => void;
  readonly onClose: () => void;
};

/** "Postavke čitanja": interface, sheet, typeface and size of the text, with "Zadani prikaz" and "Gotovo". */
export function ReadingSettings({ look, onChange, onClose }: ReadingSettingsProps) {
  const m = t.settings;
  return (
    <ToolDialog
      title={m.title}
      onClose={onClose}
      foot={
        <>
          <button type="button" className={css.soft} onClick={() => onChange({ reset: true })}>{m.reset}</button>
          <button type="button" className={css.primary} data-first="done" onClick={onClose}><Glyph name="Check" size={17} />{t.done}</button>
        </>
      }
    >
      <div className={css.stack}>
        <div>{m.interface}</div>
        <div className={css.types}>
          <Choice icon="Moon" label={m.graphite} on={look.theme === "dark"} onClick={() => onChange({ set: "theme", value: "dark" })} />
          <Choice icon="Sun" label={m.light} on={look.theme === "light"} onClick={() => onChange({ set: "theme", value: "light" })} />
        </div>
        <div>{m.sheet}</div>
        <div className={css.types}>
          <Choice icon="FileText" label={m.sheetLight} on={look.paper === "light"} onClick={() => onChange({ set: "paper", value: "light" })} />
          <Choice icon="Moon" label={m.sheetDark} on={look.paper === "dark"} onClick={() => onChange({ set: "paper", value: "dark" })} />
        </div>
        <div>{m.typeface}</div>
        <div className={css.types}>
          <Choice icon="BookOpen" label={m.serif} on={!look.sans} onClick={() => onChange({ set: "sans", value: false })} />
          <Choice icon="Type" label={m.sans} on={look.sans} onClick={() => onChange({ set: "sans", value: true })} />
        </div>
        <div className={css.between}>
          <span>{m.size}</span>
          <SizeControl size={look.size} onStep={(step) => onChange({ step })} />
        </div>
      </div>
    </ToolDialog>
  );
}

/** Smaller, the size in per cent, bigger: the package's size control, 80 to 150 per cent in steps of 10 (the model clamps). */
export function SizeControl({ size, onStep }: { size: number; onStep: (step: number) => void }) {
  const m = t.settings;
  return (
    <div className={css.sizeRow}>
      <button type="button" className={css.iconBtn} aria-label={m.smaller} title={m.smaller} onClick={() => onStep(-10)}>
        <Glyph name="Minus" />
      </button>
      <b aria-live="polite">{m.percent(size)}</b>
      <button type="button" className={css.iconBtn} aria-label={m.bigger} title={m.bigger} onClick={() => onStep(10)}>
        <Glyph name="Plus" />
      </button>
    </div>
  );
}
