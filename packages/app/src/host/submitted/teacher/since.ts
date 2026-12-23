// What became of a paragraph since an earlier submission. It states what the two texts show, never whether a change answers a comment.
import type { Parts, ReaderKit } from "../reader";
import { diffMarkup, type ReaderComment, type ReaderVersion } from "../reader-model";

type Changes = Pick<Parts, "commentNote" | "perform" | "barTools"> & {
  /** The sign beside a paragraph that differs from the submission before this one. */
  readonly sign: (block: string) => string;
};

/** `readVersion` asks for the text of an earlier version; the reader is drawn again when it comes. */
export function changesSince(kit: ReaderKit, readVersion: (revision: number) => void): Changes {
  let signs = true;
  // The newest submission up to `revision`, but never the one being read.
  const before = (revision: number) => kit.data().versions.filter((v) => v.revision <= revision && v.revision < kit.data().revision).at(-1);
  const last = () => before(kit.data().revision);
  const known = (v: ReaderVersion) => { if (!v.text && !v.failed) readVersion(v.revision); return v.text; };
  // None for a comment on the version being read, and for one older than every submission.
  const seen = (c: ReaderComment) => (c.origin && c.origin.revision < kit.data().revision ? before(c.origin.revision) : undefined);

  function show(base: ReaderVersion, block: string, context = "") {
    const is = kit.content(block), now = "V" + kit.data().revision;
    kit.dlg("Promjena odlomka", `<div class="fr-stack">${context}
 <div class="fr-proofread fr-change"><div class="fr-eyebrow"><em></em> Od V${base.revision} do ${now}</div><p>${diffMarkup(base.text?.get(block) ?? "", is)}</p>
 <div class="fr-row fr-wrap"><span><del>Uklonjeno</del> iz V${base.revision}</span><span><ins>Dodano</ins> u ${now}</span></div></div></div>`,
    kit.B("dismiss", "Zatvori", "", "soft") + (is ? kit.B("passage:" + block, "U radu", "ScanText", "primary") : ""), "fr-modalwide");
  }

  return {
    commentNote: (c) => {
      const base = seen(c);
      if (!base || !c.origin) return "";
      const name = "V" + base.revision;
      if (base.failed) return `<p class="fr-fine">Verzija ${name} nije se učitala za usporedbu.</p>`;
      const was = known(base)?.get(c.origin.block), is = kit.content(c.origin.block);
      // Without its text in that version there is nothing to compare with.
      if (!was) return "";
      return was === is ? `<p class="fr-fine">Bez promjene od ${name}</p>`
        : `<div class="fr-row">${kit.B("since:" + c.id, (is ? "Promijenjeno od " : "Uklonjeno od ") + name, "Columns2", "quiet gold")}</div>`;
    },
    sign: (block) => {
      const base = signs ? last() : undefined, text = base && known(base), is = kit.content(block);
      if (!base || !text || !is || text.get(block) === is) return "";
      return kit.IB("changed:" + block, "Columns2", `${text.has(block) ? "Promijenjeno od" : "Dodano nakon"} V${base.revision}, ${kit.chapterName(block)}`, 15, "fr-changed");
    },
    barTools: () => {
      const base = last();
      return base && !base.failed ? kit.btn("signs", kit.I("Columns2"), "icon-btn fr-signs" + (signs ? " fr-gold" : ""), "Oznake promjena od V" + base.revision, `aria-pressed="${signs}"`) : "";
    },
    perform: (a, k) => {
      if (a === "signs") { signs = !signs; kit.redraw(); }
      if (a === "changed") { const base = last(); if (base?.text) show(base, k); }
      const c = a === "since" ? kit.data().comments.find((x) => x.id === k) : undefined, base = c && seen(c);
      if (c?.origin && base?.text) show(base, c.origin.block, `<p>${kit.esc(c.body)}</p>`);
    },
  };
}
