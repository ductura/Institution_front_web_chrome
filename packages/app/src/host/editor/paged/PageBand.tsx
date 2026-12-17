// ED-PIKSEL (prototype pages.js `gapEl`): the gap between two sheets of the paged view, drawn after the title page and after the
// contents (the gaps inside the text are the plugin's widgets). Three rows: foot (the number, empty here), band, head.
// Shown only while the sheet is paged (`article[data-paged]`, Paged.module.css); nothing is read by assistive technology.
import styles from "./Paged.module.css";

export function PageBand({ align = "center", label = "" }: { align?: "center" | "right"; label?: string }) {
  return (
    <div className={"ductura-page-gap " + styles.gap} data-align={align} aria-hidden="true">
      <span className="ductura-page-gap__f"><b>{label}</b></span>
      <span className="ductura-page-gap__g" />
      <span className="ductura-page-gap__h" />
    </div>
  );
}
