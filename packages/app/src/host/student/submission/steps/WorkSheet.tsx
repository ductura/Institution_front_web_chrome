import { breakAsText } from "@/domain/document";
import type { PaperBlock } from "../../read/paper-text";
import { excerpt } from "../../read/paper-text";
import type { TextNode } from "../work-read";
import { useFlowWork } from "./Flow";
import styles from "./flow.module.css";

/** The headings and paragraphs of the text the server holds, for the sheet of paper; nothing is added. */
export function sheetBlocks(nodes: readonly TextNode[]): readonly PaperBlock[] {
  return nodes.flatMap((node) => {
    const text = node.children.map((child) => breakAsText(child).text).join("").trim();
    return text === "" ? [] : [{ kind: node.type === "heading" ? "h" as const : "p" as const, text }];
  });
}

/**
 * The work as a page of paper beside a step: exactly the text the step has read from the server, from its beginning.
 * A picture of the text (assistive technology is not read a page), so it never says anything the step does not.
 */
export default function WorkSheet({ nodes }: { nodes: readonly TextNode[] | undefined }) {
  const { course, title } = useFlowWork();
  return (
    <div className={styles.work} aria-hidden="true">
      {course !== "" && <span className={styles.workCourse}>{course}</span>}
      <span className={styles.workTitle}>{title}</span>
      {excerpt(sheetBlocks(nodes ?? []), "start").map((block, i) => <span key={i} data-kind={block.kind}>{block.text}</span>)}
    </div>
  );
}
