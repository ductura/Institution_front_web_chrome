// From one open comment to the next, in the order of the text.
import type { ReaderKit } from "../reader";

export function nextRemark(kit: ReaderKit) {
  let last: string | null = null;
  const list = () => {
    const order = new Map(kit.data().chapters.flatMap((c, i) => c.blocks.map((id) => [id, i] as const)).map(([id, chapter], at) => [id, { chapter, at }]));
    return kit.data().comments.flatMap((c) => {
      const a = c.anchor, place = a && order.get(a.block);
      return !c.resolved && kit.validAnchor(a) && place ? [{ id: c.id, anchor: a, ...place }] : [];
    }).sort((x, y) => x.at - y.at || x.anchor.start - y.anchor.start);
  };
  return {
    button: () => (list().length > 1 ? `<div class="fr-row fr-next">${kit.B("nextRemark", "Sljedeći u radu", "ArrowRight", "quiet", 'aria-keyshortcuts="K" title="Tipka K, natrag Shift i K"')}</div>` : ""),
    go(back = false) {
      const all = list();
      if (!all.length) return kit.message("Nema otvorenih komentara u tekstu.");
      // From the last one while the reader is still in its chapter, otherwise from the chapter on the screen.
      const here = all.findIndex((c) => c.id === last), active = kit.activeChapter();
      const next = here >= 0 && all[here]!.chapter === active ? here + (back ? -1 : 1)
        : back ? all.findLastIndex((c) => c.chapter < active) : all.findIndex((c) => c.chapter >= active);
      const at = back ? (next < 0 ? all.length - 1 : next) : next < 0 || next >= all.length ? 0 : next, found = all[at]!;
      last = found.id;
      if (kit.mode() !== "read") kit.view("read", false);
      kit.openPanel("remarks"); kit.renderSide();
      kit.locateAnchor(found.anchor);
      kit.message(`Komentar ${at + 1} od ${all.length}`);
      document.querySelector(`#rail [data-act="remark:${CSS.escape(found.id)}"]`)?.closest(".fr-record")?.scrollIntoView({ block: "nearest" });
    },
  };
}
