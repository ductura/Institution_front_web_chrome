// WEB-2136 (paritet E, §1.2/§1.5/§1.12): the shell's view state as data. The
// widths are the editor's own (layout-settings: same numbers, same storage
// key, so the panel layout reads the choice at its next mount); the outline
// choice is kept in the tab only, as the prototype keeps `#ed.outline-only`.
import {
  BREAKPOINTS, DEFAULT_SETTINGS, loadSettings, onSettingsChange, PANEL_WIDTHS, RAIL_WIDTHS, saveSettings, type LayoutSettings, type PanelSize, type RailSize,
} from "../../../../../../src/components/editor/layout/layout-settings.ts";

export const WIDTH_KEYS = ["narrow", "medium", "wide"] as const;
export type Side = "rail" | "panel";

export type ShellView = { readonly outlineOnly: boolean; readonly widths: LayoutSettings };

export const DEFAULT_VIEW: ShellView = { outlineOnly: false, widths: DEFAULT_SETTINGS };

/** The pixel width a side takes at a size. */
export const widthPx = (side: Side, size: RailSize | PanelSize): number =>
  side === "rail" ? RAIL_WIDTHS[size as RailSize] : PANEL_WIDTHS[size as PanelSize];

export function withWidth(view: ShellView, side: Side, size: (typeof WIDTH_KEYS)[number]): ShellView {
  return { ...view, widths: { ...view.widths, [side]: size } };
}

export const withOutline = (view: ShellView, outlineOnly: boolean): ShellView => ({ ...view, outlineOnly });

/**
 * ED-SIRINE-PANELA (Daniel 19. 12.): at their default the columns are the sample's `--left` and `--right` (editor.css),
 * growing with the window between their limits (263 px and 362 px at 1440). The wider choices stay the editor's own.
 * Rounded down to whole pixels, so the sheet between them keeps its exact size instead of a fractional zoom.
 */
export const SAMPLE_RAIL_WIDTH = "round(down, clamp(236px, 18.3vw, 292px), 1px)";
export const SAMPLE_PANEL_WIDTH = "round(down, clamp(326px, 25.2vw, 398px), 1px)";
export const shellRailWidth = (size: RailSize): string => (size === "narrow" ? SAMPLE_RAIL_WIDTH : `${widthPx("rail", size)}px`);
export const shellPanelWidth = (size: PanelSize): string => (size === "narrow" ? SAMPLE_PANEL_WIDTH : `${widthPx("panel", size)}px`);

/**
 * The rules that apply the view to the panel layout and the editor. The layout
 * sets `--rail-w`/`--panel-w` inline, so the choice is made with !important
 * (above BREAKPOINTS.panel, as the layout does for the panel). In "samo naslovi"
 * only h1–h3 are drawn.
 */
export function shellCss(view: ShellView): string {
  const rules = [
    `[style*="--rail-w"] { --rail-w: ${shellRailWidth(view.widths.rail)} !important; }`,
    `@media (min-width: ${BREAKPOINTS.panel + 1}px) { [style*="--panel-w"] { --panel-w: ${shellPanelWidth(view.widths.panel)} !important; } }`,
  ];
  if (view.outlineOnly) rules.push(`#sadrzaj .ProseMirror > :not(h1):not(h2):not(h3) { display: none !important; }`);
  return rules.join("\n");
}

/**
 * ED-PROTOTIP-USKLADI: marks the page for the prototype's look (prototype-look.css) and gives back
 * what takes the mark off again, so leaving the workspace leaves no trace on the next screen.
 */
export const EDITOR_LOOK_ATTRIBUTE = "data-editor-look";
export function markEditorLook(root: HTMLElement): () => void {
  root.setAttribute(EDITOR_LOOK_ATTRIBUTE, "");
  return () => root.removeAttribute(EDITOR_LOOK_ATTRIBUTE);
}

/** The stored widths, or the defaults; the stored value never throws. */
export const readWidths = (): LayoutSettings => loadSettings();
/** ED-39: a width chosen elsewhere on the page (the dialog "Prilagodi panel"). */
export const watchWidths = (onChange: (widths: LayoutSettings) => void): (() => void) => onSettingsChange(onChange);
/** True when the browser kept the choice. */
export const keepWidths = (widths: LayoutSettings): boolean => saveSettings(widths);
