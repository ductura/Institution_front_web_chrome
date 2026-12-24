import { commentReplayLink } from "../../shared/replay-entry/entry";
import { Icon } from "../shell/sample-icons";
import styles from "./comment-replay.module.css";

export function CommentReplay({ href, paragraph, thread, inMenu = false }: { href: string; paragraph: string; thread: string; inMenu?: boolean }) {
  const link = commentReplayLink(href, paragraph, thread);
  if (!link) return null;
  return (
    <a className={inMenu ? styles.row : styles.link} data-comment-replay="" href={link}>
      {inMenu ? null : <Icon name="CirclePlay" size={14} />}
      Nastanak odlomka
    </a>
  );
}
