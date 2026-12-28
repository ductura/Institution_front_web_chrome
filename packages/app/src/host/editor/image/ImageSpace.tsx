"use client";

// SL-1: "Slike u radu", as approved: a line, the name and the number, a 4 px bar and a sentence. The state is told in
// words too, so the colour of the bar is never the only sign.
import type { AttachmentUsage } from "@/client/work-attachments";

import { roomText, type SpaceState } from "./image-space";
import styles from "./ImageSpace.module.css";
import { imageHostHr } from "./messages.hr";

export function ImageSpace({ usage, state, text, alone }: { usage: AttachmentUsage; state: SpaceState; text: string;
  /** In a window of its own, with nothing above it to set it apart from. */ alone?: boolean }) {
  const share = Math.min(100, (usage.usedBytes / usage.maxBytes) * 100);
  return (
    <div className={alone ? `${styles.space} ${styles.alone}` : styles.space} data-image-space={state}>
      <p className={styles.head}><span>{imageHostHr.space.title}</span><span>{roomText(usage)}</span></p>
      <div className={styles.track} role="meter" aria-label={imageHostHr.space.title} aria-valuemin={0} aria-valuemax={usage.maxBytes}
        aria-valuenow={Math.min(usage.usedBytes, usage.maxBytes)} aria-valuetext={roomText(usage)}>
        <span style={{ inlineSize: `${share}%` }} />
      </div>
      <p className={styles.about} aria-live="polite">{text}</p>
    </div>
  );
}
