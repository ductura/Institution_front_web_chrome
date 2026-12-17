import { commentReplayLink } from "../../teacher/n09/entry";
import styles from "./comment-replay.module.css";

export function CommentReplay({ href, paragraph, thread }: { href: string; paragraph: string; thread: string }) {
  const link = commentReplayLink(href, paragraph, thread);
  if (!link) return null;
  return (
    <a className={styles.link} data-comment-replay="" href={link}>
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinejoin="round">
        <path d="M4 2.5 13 8 4 13.5Z" />
      </svg>
      Nastanak odlomka
    </a>
  );
}
