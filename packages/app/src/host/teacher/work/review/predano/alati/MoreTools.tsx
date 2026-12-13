import { Glyph, type GlyphName } from "./glyph";
import { ToolDialog } from "./ToolDialog";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

export type MoreToolsAction = "whole" | "compare" | "about" | "student" | "download" | "settings";

/** The address of each other view of the same work; `null` hides the link. The shell (P0) decides the routes. */
export type MoreToolsLinks = {
  readonly mentor: string | null;
  /** Only for the version that has a replay. */
  readonly replay: string | null;
  readonly defence: string | null;
  readonly studio: string | null;
};

export type MoreToolsProps = {
  /** The locked version the whole work shows, for the line under "Cijeli rad". */
  readonly version: number;
  readonly onChoose: (action: MoreToolsAction) => void;
  readonly links: MoreToolsLinks;
  /** A closing line, only when it is true where the shell is (for example where the notes are kept). */
  readonly note?: string;
  readonly onClose: () => void;
};

/** "Ostali alati": the menu "Predani rad" with every view and tool, and the links to the other views. */
export function MoreTools({ version, onChoose, links, note, onClose }: MoreToolsProps) {
  const m = t.more;
  const rows: readonly { action: MoreToolsAction; icon: GlyphName; label: string; sub: string }[] = [
    { action: "whole", icon: "BookOpen", label: m.whole, sub: m.wholeSub(version) },
    { action: "compare", icon: "Columns2", label: m.compare, sub: m.compareSub },
    { action: "about", icon: "FileCheck2", label: m.about, sub: m.aboutSub },
    { action: "student", icon: "Eye", label: m.student, sub: m.studentSub },
    { action: "download", icon: "Download", label: m.download, sub: m.downloadSub },
    { action: "settings", icon: "SunMoon", label: m.settings, sub: m.settingsSub },
  ];
  const others: readonly { href: string | null; icon: GlyphName; label: string; sub: string }[] = [
    { href: links.mentor, icon: "MessagesSquare", label: m.mentor, sub: m.mentorSub },
    { href: links.replay, icon: "CirclePlay", label: m.replay, sub: m.replaySub },
    { href: links.defence, icon: "Speech", label: m.defence, sub: m.defenceSub },
    { href: links.studio, icon: "LayoutGrid", label: m.studio, sub: m.studioSub },
  ];
  const shown = others.filter((o) => o.href !== null);
  return (
    <ToolDialog title={m.title} onClose={onClose}>
      <div className={`${css.stack} ${css.list}`}>
        {rows.map((row) => (
          <button key={row.action} type="button" className={css.navRow} onClick={() => { onClose(); onChoose(row.action); }}>
            <Glyph name={row.icon} size={21} />
            <span><b>{row.label}</b><small>{row.sub}</small></span>
          </button>
        ))}
        {shown.length > 0 ? <div className={css.fine}>{m.others}</div> : null}
        {shown.map((o) => (
          <a key={o.label} className={css.navRow} href={o.href ?? undefined}>
            <Glyph name={o.icon} size={21} />
            <span><b>{o.label}</b><small>{o.sub}</small></span>
          </a>
        ))}
        {note === undefined ? null : <p className={css.fine}>{note}</p>}
      </div>
    </ToolDialog>
  );
}
