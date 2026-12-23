import styles from "./FacultyCoverPage.module.css";

export type FacultyCoverLine = {
  readonly role: string;
  readonly text: string;
  readonly group?: number;
  readonly style?: { readonly font?: string; readonly sizePt?: number; readonly bold?: boolean; readonly italic?: boolean; readonly uppercase?: boolean; readonly align?: "left" | "center" | "right" };
};

/** FAK-20: the title page as the faculty's template lays it out, top to bottom. */
export type FacultyCover = readonly FacultyCoverLine[];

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
export function FacultyCoverPage({ lines, basePt }: { lines: FacultyCover; basePt: number }) {
  return (
    <section aria-label="Naslovnica" className={styles.page} data-faculty-cover="">
      {coverGroups(lines).map((group, i) => (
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
    </section>
  );
}
