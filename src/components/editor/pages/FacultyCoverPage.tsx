import styles from "./FacultyCoverPage.module.css";
import { CoverNoteLine, type CoverNote } from "./CoverPage";

export type FacultyCoverLine = {
  readonly role: string;
  readonly text: string;
  readonly group?: number;
  readonly style?: { readonly font?: string; readonly sizePt?: number; readonly bold?: boolean; readonly italic?: boolean; readonly uppercase?: boolean; readonly align?: "left" | "center" | "right" };
};

/** FAK-20: the title page as the faculty's template lays it out; `note` says where the layout is from and what is missing. */
export type FacultyCover = { readonly lines: readonly FacultyCoverLine[]; readonly note: string };

/** Neighbouring lines of one group of the template stay together; the space of the page goes between the groups. */
export function coverGroups(lines: readonly FacultyCoverLine[]): readonly (readonly FacultyCoverLine[])[] {
  const groups: FacultyCoverLine[][] = [];
  lines.forEach((line, i) => {
    if (i === 0 || line.group !== lines[i - 1]!.group) groups.push([]);
    groups.at(-1)!.push(line);
  });
  return groups;
}

/** `basePt` is the size of the sheet's text (1em of the frame), so a template's points keep their proportion to it. */
export function FacultyCoverPage({ cover, basePt, onEdit }: { cover: FacultyCover; basePt: number; onEdit?: CoverNote["onEdit"] }) {
  return (
    <section aria-label="Naslovnica" className={styles.page} data-faculty-cover="">
      {coverGroups(cover.lines).map((group, i) => (
        <div key={i}>
          {group.map(({ role, text, style = {} }, j) => (
            <p key={j} data-role={role} className={styles.line} style={{
              fontFamily: style.font ? `"${style.font}", serif` : undefined,
              fontSize: style.sizePt ? `${style.sizePt / basePt}em` : undefined,
              fontWeight: style.bold ? 700 : undefined,
              fontStyle: style.italic ? "italic" : undefined,
              textTransform: style.uppercase ? "uppercase" : undefined,
              textAlign: style.align,
            }}>{text}</p>
          ))}
        </div>
      ))}
      {onEdit && <CoverNoteLine text={cover.note} onEdit={onEdit} />}
    </section>
  );
}
