// What became of a commented paragraph since the version its comment was written on. It states what the two texts show, never whether the change answers the comment.
import type { Parts, ReaderKit } from "../reader";
import { diffMarkup, type ReaderComment } from "../reader-model";

/** `readVersion` asks for the text of an earlier version; the panel is drawn again when it comes. */
export function commentChanges(kit: ReaderKit, readVersion: (revision: number) => void): Pick<Parts, "commentNote" | "perform"> {
  function since(c: ReaderComment) {
    const { versions, revision } = kit.data(), place = c.origin;
    // The newest submission the comment can already have seen; none for a comment on the version being read.
    const base = place && place.revision < revision ? versions.filter((v) => v.revision <= place.revision).at(-1) : undefined;
    return place && base ? { base, block: place.block, was: base.text?.get(place.block), is: kit.content(place.block) } : null;
  }
  return {
    commentNote: (c) => {
      const found = since(c);
      if (!found) return "";
      const { base, was, is } = found, name = "V" + base.revision;
      if (base.failed) return `<p class="fr-fine">Verzija ${name} nije se učitala za usporedbu.</p>`;
      if (!base.text) { readVersion(base.revision); return ""; }
      // Without its text in that version there is nothing to compare with.
      if (!was) return "";
      return was === is ? `<p class="fr-fine">Bez promjene od ${name}</p>`
        : `<div class="fr-row">${kit.B("since:" + c.id, (is ? "Promijenjeno od " : "Uklonjeno od ") + name, "Columns2", "quiet gold")}</div>`;
    },
    perform: (a, k) => {
      const c = a === "since" ? kit.data().comments.find((x) => x.id === k) : undefined, found = c && since(c);
      if (!found) return;
      const { base, block, was = "", is } = found, now = "V" + kit.data().revision;
      kit.dlg("Promjena odlomka", `<div class="fr-stack"><p>${kit.esc(c.body)}</p>
 <div class="fr-proofread fr-change"><div class="fr-eyebrow"><em></em> V${base.revision} i ${now}</div><p>${diffMarkup(was, is)}</p>
 <div class="fr-row fr-wrap"><span><del>Uklonjeno</del> iz V${base.revision}</span><span><ins>Dodano</ins> u ${now}</span></div></div></div>`,
      kit.B("dismiss", "Zatvori", "", "soft") + (is ? kit.B("passage:" + block, "U radu", "ScanText", "primary") : ""), "fr-modalwide");
    },
  };
}
