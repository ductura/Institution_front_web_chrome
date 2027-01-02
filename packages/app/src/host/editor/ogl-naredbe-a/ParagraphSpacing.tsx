import { useEffect, useState, type ReactNode } from "react";
import { DOCUMENT_COLORS, type ParagraphBorder, type ParagraphLayoutValue, type TabStop } from "../../../../../editor-core/src/document/document/layout-v5";
import { OglField } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { readFormatRules, type RulesRead } from "../format-check/format-rules-port";
import { sameValue, SPACING_KEYS, type Spacing, type SpacingKey } from "./paragraph-spacing-keys";
import { paragraphSpacingHr as t } from "./paragraph-spacing.messages.hr";
import styles from "./StyleGuide.module.css";
import { TabStopFields } from "./TabStopFields";

const decimal = (value: number) => value.toLocaleString("hr-HR", { maximumFractionDigits: 2 });
const points = (twips: number) => [twips, `${decimal(twips / 20)} pt`] as const;
const box = (style: ParagraphBorder["style"]): ParagraphBorder => ({ sides: ["top", "right", "bottom", "left"], style, width: 4 });

const SPACES = [0, 120, 240, 360, 480].map(points);
const OPTIONS: Record<SpacingKey, readonly (readonly [unknown, string])[]> = {
  lineSpacing: [100, 115, 150, 200].map((percent) => [percent, decimal(percent / 100)]),
  spaceBefore: SPACES,
  spaceAfter: SPACES,
  firstLineIndent: [[0, t.noIndent], [709, t.firstLine], [-709, t.hanging]],
  border: [
    [box("single"), t.borders.box],
    [{ sides: ["left"], style: "single", width: 12 }, t.borders.left],
    [{ sides: ["bottom"], style: "single", width: 4 }, t.borders.bottom],
    [box("double"), t.borders.double],
    [box("dashed"), t.borders.dashed],
  ],
  shading: DOCUMENT_COLORS.map((color) => [color, t.colors[color]]),
};

/** ED-POB-118. A line spacing other than the one the assignment asks for is marked, never refused. */
export function ParagraphSpacing({ assignmentId, values, onChange, tabs, onTabs, read = readFormatRules }: {
  assignmentId?: string;
  values: Spacing;
  onChange: (key: SpacingKey, value: ParagraphLayoutValue[SpacingKey]) => void;
  /** ED-POB-121: absent where stops are not edited (the named styles). */
  tabs?: TabStop[] | null;
  onTabs?: (value: TabStop[] | undefined | "invalid") => void;
  read?: (assignmentId: string) => Promise<RulesRead>;
}): ReactNode {
  const [required, setRequired] = useState<number | null>(null);
  useEffect(() => {
    if (!assignmentId) return;
    let live = true;
    void read(assignmentId).then((result) => { if (live && result.kind === "ready") setRequired(result.rules.spacing); }, () => {});
    return () => { live = false; };
  }, [assignmentId, read]);
  const line = values.lineSpacing;
  return <fieldset className={styles.spacing}>
    <legend>{t.title}</legend>
    {SPACING_KEYS.map((key) => {
      const value = values[key];
      const index = OPTIONS[key].findIndex(([option]) => sameValue(option, value));
      // "mixed" and "other" only show what is there; choosing them is not possible.
      const shown = value === null ? "mixed" : value === undefined ? "" : index < 0 ? "other" : String(index);
      return <OglField name={t[key]} key={key}>
        <select value={shown} onChange={(e) => {
          const next = e.currentTarget.value;
          onChange(key, (next === "" ? undefined : OPTIONS[key][Number(next)]![0]) as ParagraphLayoutValue[SpacingKey]);
        }}>
          {shown === "mixed" && <option value="mixed" disabled>{t.mixed}</option>}
          {shown === "other" && <option value="other" disabled>{typeof value === "number" && key === "lineSpacing" ? decimal(value / 100) : typeof value === "number" && key !== "firstLineIndent" ? `${decimal(value / 20)} pt` : t.other}</option>}
          <option value="">{t.unset}</option>
          {OPTIONS[key].map(([, label], at) => <option value={at} key={label}>{label}</option>)}
        </select>
      </OglField>;
    })}
    {required !== null && typeof line === "number" && line !== Math.round(required * 100) &&
      <p className={styles.deviation} role="status">{t.deviation(decimal(required))}</p>}
    {onTabs && <TabStopFields stops={tabs} onChange={onTabs} />}
  </fieldset>;
}
