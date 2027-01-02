// ED-PIKSEL (prototype pages.js `gapEl`): the gap between two sheets of the paged view, drawn by React: after the title page, after
// the contents and in the replay's text (the gaps inside the editor's text are the plugin's widgets). Three rows: foot, band, head.
// Shown only while the sheet is paged (`article[data-pages]`, Paged.module.css); nothing is read by assistive technology.
import { GAP_CLASS } from "./block-measure";
import styles from "./Paged.module.css";
import type { RunningText } from "./running-pages";

export function PageBand({ align = "center", label = "", as: Tag = "div", fill = 0, end = false, header }: {
  align?: "center" | "right"; label?: string;
  /** `span` for a cut between two lines of a paragraph, `li` inside a list. */
  as?: "div" | "li" | "span";
  /** The empty paper left above the foot of the page that ends. */
  fill?: number;
  /** The foot of the last page only. */
  end?: boolean;
  /** ED-POB-123: the head of the page after the band. */
  header?: RunningText | null;
}) {
  return (
    <Tag className={`${GAP_CLASS} ${styles.gap}`} data-align={align} data-inline={Tag === "span" ? "" : undefined} data-end={end ? "" : undefined}
      style={fill ? { paddingTop: fill } : undefined} aria-hidden="true">
      <span className={`${GAP_CLASS}__f`}><b>{label}</b></span>
      <span className={`${GAP_CLASS}__g`} />
      <span className={`${GAP_CLASS}__h`} data-running={header ? "" : undefined}>{header?.map((text, i) => <b key={i}>{text}</b>)}</span>
    </Tag>
  );
}
