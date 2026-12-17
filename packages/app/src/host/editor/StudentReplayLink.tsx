"use client";

import { useOnline } from "@/client/online-status";
import { replayLink } from "../teacher/n09/entry";
import styles from "./StudentReplayLink.module.css";

/** Keep the live editor and its selection mounted while reading the recorded changes. */
export function StudentReplayLink({ href, paragraph }: { href: string; paragraph?: string }) {
  const online = useOnline();
  if (!online) return null;
  const target = paragraph === undefined ? { kind: "step" as const, index: 0 } : { kind: "paragraph" as const, id: paragraph };
  const url = replayLink(href, "work", target);
  // A rejected paragraph must not silently open the whole work.
  if (url === href) return null;
  const label = target.kind === "paragraph" ? "Reproduciraj odlomak" : "Reprodukcija";
  const title = label + " (nova kartica)";
  return (
    <a className={target.kind === "paragraph" ? styles.selection : styles.action} data-student-replay={target.kind === "paragraph" ? "paragraph" : "work"}
      href={url} target="_blank" rel="noopener" aria-label={title} title={title}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="currentColor" d="M5 3l15 9-15 9z" /></svg>
      <span>{label}</span>
    </a>
  );
}
