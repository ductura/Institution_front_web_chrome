import styles from "./DialogsB.module.css";

/** The sample's Lucide drawings (public/ogledni-rad/vendor/icons.js), same 24 grid and stroke 1.75. Shared by the dialogs of STUD-7. */
export function Glyph({ d }: { d: string }) {
  return <svg className={styles.glyph} viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: d }} />;
}
export const TARGET = "<circle cx=\"12\" cy=\"12\" r=\"10\"/><circle cx=\"12\" cy=\"12\" r=\"6\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/>";
