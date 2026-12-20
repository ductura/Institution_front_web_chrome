import { useId, type CSSProperties, type ReactNode } from "react";
import { WORK_TYPES, type Context } from "../work/review/model";
import { workFrameMessages as text } from "./messages.hr";
import styles from "./paper.module.css";

// The engraving follows Nastavnik/dist/ui.js. Its gradient belongs to this copy of the sheet.
const waves = Array.from({ length: 34 }, (_, index) => {
  const t = index / 33;
  return <path key={index} d={`M-10 ${142 + t * 10}C85 ${112 + t * 77} 135 ${25 + t * 99} 224 ${61 + t * 39}S350 ${14 + t * 144} 434 ${-32 + t * 120}`} />;
});

export function Engraving() {
  const tint = useId();
  return (
    <svg className={styles.engraving} aria-hidden="true" viewBox="0 0 405 165" preserveAspectRatio="xMaxYMin slice">
      <defs>
        <linearGradient id={tint}>
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset=".47" stopColor="currentColor" stopOpacity=".48" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".96" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${tint})`} strokeWidth=".67" fill="none">{waves}</g>
      <g fill="currentColor">
        {["translate(295 48) rotate(-15) scale(.65)", "translate(258 30) rotate(4) scale(.43)", "translate(316 19) rotate(-4) scale(.32)"]
          .map((transform) => <path key={transform} transform={transform} d="M-25 -9 Q-9 -10 0 1 Q9 -10 25 -11 Q9 -6 0 6 Q-9 -5 -25 -9Z" />)}
      </g>
    </svg>
  );
}

/** Keep the title outside the verified text and its selection and comment offsets. */
export default function StudioPaper({ submitted = false, context, studentName, scale, dark, children }: {
  submitted?: boolean; context: Context | null; studentName: string | null; scale: number; dark: boolean; children: ReactNode;
}) {
  return (
    <div className={styles.paper} data-paper={dark ? "dark" : "light"} style={{ "--paper-scale": scale / 100 } as CSSProperties}>
      <div className={styles.heading}>
        {!submitted && <Engraving />}
        {context && <div className={styles.kicker}>{WORK_TYPES[context.workType]}</div>}
        <div className={styles.title} role="heading" aria-level={2}>{context?.title ?? text.workKind}</div>
        <div className={styles.author}>
          <span>{studentName ?? text.noName}</span>
          {context?.course && <><i aria-hidden="true" /><span>{context.course}</span></>}
        </div>
      </div>
      {children}
    </div>
  );
}
